import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import Docker from 'dockerode';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { authMiddleware, requireRole, rateLimit } from './middleware.js';
import type { AuthRequest } from './middleware.js';
import {
  hasUser, createInitialUser, createUser, getUser,
  getAllUsers, deleteUser, updateUserRole, isValidUsername
} from './storage.js';
import { generateToken, comparePassword, verifyToken } from './auth.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 3002;
const execFileAsync = promisify(execFile);

// HTTP & WebSocket server
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || "*"
}));
app.use(express.json());

// Docker Client
const docker = new Docker({
  socketPath: process.platform === 'win32'
    ? '//./pipe/docker_engine'
    : '/var/run/docker.sock'
});

// --- WebSocket Authentication ---
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) {
    return next(new Error('Authentication error: Token required'));
  }

  const payload = verifyToken(token);
  if (!payload) {
    return next(new Error('Authentication error: Invalid token'));
  }

  (socket as any).user = { username: payload.username, role: payload.role };
  next();
});

// --- WebSocket Logic ---
io.on('connection', (socket) => {
  console.log('Client connected to socket:', socket.id);

  // Terminal attach
  socket.on('attach-terminal', async (containerId: string) => {
    try {
      console.log(`Attaching terminal to container: ${containerId}`);
      const container = docker.getContainer(containerId);

      const exec = await container.exec({
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
        Tty: true,
        Cmd: ['/bin/sh'],
      });

      const stream = await exec.start({
        hijack: true,
        stdin: true,
      });

      stream.on('data', (chunk: Buffer) => {
        socket.emit('terminal-output', chunk.toString('utf-8'));
      });

      socket.on('terminal-input', (data: string) => {
        stream.write(data);
      });

      socket.on('terminal-resize', (size: { cols: number, rows: number }) => {
        exec.resize({ h: size.rows, w: size.cols }).catch(() => { });
      });

      socket.on('disconnect', () => {
        console.log('Client disconnected, closing stream');
        stream.end();
      });

    } catch (error) {
      console.error('Error attaching terminal:', error);
      socket.emit('terminal-error', 'Failed to attach terminal');
    }
  });

  // Log streaming
  socket.on('attach-logs', async (containerId: string) => {
    try {
      const container = docker.getContainer(containerId);

      // Send initial batch of logs
      const initialLogs = await container.logs({
        stdout: true,
        stderr: true,
        tail: 500,
        timestamps: true
      }) as Buffer;
      socket.emit('logs-output', initialLogs.toString('utf-8'));

      // Stream new logs
      const logStream = await container.logs({
        follow: true,
        stdout: true,
        stderr: true,
        tail: 0,
        timestamps: true,
        since: Math.floor(Date.now() / 1000)
      });

      (logStream as any).on('data', (chunk: Buffer) => {
        socket.emit('logs-output', chunk.toString('utf-8'));
      });

      (logStream as any).on('end', () => {
        socket.emit('logs-end');
      });

      socket.on('detach-logs', () => {
        (logStream as any).destroy();
      });

      socket.on('disconnect', () => {
        (logStream as any).destroy();
      });

    } catch (error) {
      console.error('Error attaching logs:', error);
      socket.emit('logs-error', 'Failed to attach log stream');
    }
  });
});

// ============================================================
// PUBLIC ROUTES (no authentication required)
// ============================================================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Docker Manager API is accessible' });
});

app.get('/api/auth/status', (_req, res) => {
  res.json({ setupRequired: !hasUser() });
});

// Initial setup - create first admin user
app.post('/api/auth/setup', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    if (!isValidUsername(username)) {
      return res.status(400).json({ error: 'Username must be 3-32 characters, alphanumeric and underscores only' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const user = await createInitialUser(username, password);
    res.json({ success: true, message: 'Admin user created successfully' });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// Login with rate limiting (5 attempts per 15 minutes per IP)
app.post('/api/auth/login', rateLimit(5, 15 * 60 * 1000), async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const user = getUser(username);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isValid = await comparePassword(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = generateToken(username, user.role);
    res.json({ token, username, role: user.role });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// PROTECTED ROUTES (authentication required for all below)
// ============================================================

app.use('/api', authMiddleware);

// Token verification endpoint
app.get('/api/auth/verify', (req: AuthRequest, res) => {
  res.json({ valid: true, username: req.user!.username, role: req.user!.role });
});

// --- User Management (admin only) ---

app.get('/api/users', requireRole('admin'), (_req, res) => {
  res.json(getAllUsers());
});

app.post('/api/users', requireRole('admin'), async (req, res) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    if (!isValidUsername(username)) {
      return res.status(400).json({ error: 'Username must be 3-32 characters, alphanumeric and underscores only' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const validRoles = ['admin', 'operator', 'viewer'];
    if (role && !validRoles.includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be admin, operator, or viewer' });
    }

    const user = await createUser(username, password, role || 'operator');
    res.json({ success: true, username: user.username, role: user.role });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/users/:username', requireRole('admin'), (req: AuthRequest, res) => {
  try {
    const { username } = req.params;
    if (typeof username !== 'string') {
      return res.status(400).json({ error: 'Invalid username parameter' });
    }

    if (username === req.user!.username) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    const deleted = deleteUser(username);
    if (!deleted) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true, message: `User '${username}' deleted` });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.put('/api/users/:username/role', requireRole('admin'), (req, res) => {
  try {
    const { username } = req.params;
    const { role } = req.body;

    if (typeof username !== 'string') {
      return res.status(400).json({ error: 'Invalid username parameter' });
    }

    const validRoles = ['admin', 'operator', 'viewer'];
    if (!role || !validRoles.includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be admin, operator, or viewer' });
    }

    const updated = updateUserRole(username, role);
    if (!updated) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true, message: `Role updated to '${role}'` });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// --- Docker Info ---

app.get('/api/info', async (_req, res) => {
  try {
    const info = await docker.info();
    const version = await docker.version();
    res.json({ info, version });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- Container Endpoints ---

app.get('/api/containers', async (_req, res) => {
  try {
    const containers = await docker.listContainers({ all: true });
    res.json(containers);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/containers/:id/stats', async (req, res) => {
  const { id } = req.params;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid container ID' });
  }

  try {
    const container = docker.getContainer(id);
    const stats = await container.stats({ stream: false }) as any;

    const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
    const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
    const cpuPercent = systemDelta > 0
      ? (cpuDelta / systemDelta) * (stats.cpu_stats.online_cpus || 1) * 100
      : 0;

    const memUsage = stats.memory_stats.usage || 0;
    const memLimit = stats.memory_stats.limit || 1;
    const memPercent = (memUsage / memLimit) * 100;

    let netInput = 0;
    let netOutput = 0;
    if (stats.networks) {
      Object.values(stats.networks).forEach((network: any) => {
        netInput += network.rx_bytes || 0;
        netOutput += network.tx_bytes || 0;
      });
    }

    res.json({
      cpu: cpuPercent.toFixed(2),
      memory: {
        usage: memUsage,
        limit: memLimit,
        percent: memPercent.toFixed(2)
      },
      network: {
        input: netInput,
        output: netOutput
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/containers/:id/logs', async (req, res) => {
  const { id } = req.params;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid container ID' });
  }
  const { tail = '500' } = req.query;

  try {
    const container = docker.getContainer(id);
    const logs = await container.logs({
      stdout: true,
      stderr: true,
      tail: parseInt(tail as string),
      timestamps: true
    }) as Buffer;

    res.setHeader('Content-Type', 'text/plain');
    res.send(logs.toString('utf8'));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/containers/:id/inspect', async (req, res) => {
  const { id } = req.params;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid container ID' });
  }
  try {
    const container = docker.getContainer(id);
    const info = await container.inspect();
    res.json(info);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/containers/create', requireRole('admin', 'operator'), async (req, res) => {
  const { image, name, ports, env, volumes, restartPolicy, network } = req.body;

  if (!image) {
    return res.status(400).json({ error: 'Image is required' });
  }

  try {
    // Build port bindings
    const portBindings: any = {};
    const exposedPorts: any = {};
    if (ports && Array.isArray(ports)) {
      ports.forEach((p: { hostPort: string; containerPort: string; protocol?: string }) => {
        const key = `${p.containerPort}/${p.protocol || 'tcp'}`;
        portBindings[key] = [{ HostPort: p.hostPort }];
        exposedPorts[key] = {};
      });
    }

    // Build volume binds
    const binds: string[] = [];
    if (volumes && Array.isArray(volumes)) {
      volumes.forEach((v: { hostPath: string; containerPath: string; readOnly?: boolean }) => {
        binds.push(`${v.hostPath}:${v.containerPath}${v.readOnly ? ':ro' : ''}`);
      });
    }

    const config: any = {
      Image: image,
      Env: env || [],
      ExposedPorts: exposedPorts,
      HostConfig: {
        PortBindings: portBindings,
        Binds: binds.length > 0 ? binds : undefined,
        RestartPolicy: restartPolicy ? { Name: restartPolicy } : undefined,
      }
    };

    if (name) config.name = name;

    if (network) {
      config.NetworkingConfig = {
        EndpointsConfig: {
          [network]: {}
        }
      };
    }

    const container = await docker.createContainer(config);
    await container.start();

    res.json({ message: 'Container created and started', id: container.id });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/containers/:id/update', requireRole('admin', 'operator'), async (req, res) => {
  const { id } = req.params;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid container ID' });
  }

  const { PortBindings, Env, CpuQuota, CpuPeriod, Memory } = req.body;

  console.log(`[UPDATE] Request for container ${id}`);

  try {
    const container = docker.getContainer(id);
    const info = await container.inspect();

    const config: any = {
      name: info.Name.substring(1),
      Image: info.Config.Image,
      Env: Env || info.Config.Env,
      Labels: info.Config.Labels,
      NetworkingConfig: info.NetworkSettings
        ? { EndpointsConfig: info.NetworkSettings.Networks }
        : undefined,
      HostConfig: {
        ...info.HostConfig,
        PortBindings: PortBindings || info.HostConfig.PortBindings,
        RestartPolicy: info.HostConfig.RestartPolicy,
        Binds: info.HostConfig.Binds,
        Mounts: info.HostConfig.Mounts,
      },
      ExposedPorts: Object.keys(PortBindings || info.HostConfig.PortBindings || {}).reduce((acc: any, key) => {
        acc[key] = {};
        return acc;
      }, {})
    };

    // Apply resource limits if provided
    if (CpuQuota !== undefined) config.HostConfig.CpuQuota = CpuQuota;
    if (CpuPeriod !== undefined) config.HostConfig.CpuPeriod = CpuPeriod;
    if (Memory !== undefined) config.HostConfig.Memory = Memory;

    await container.stop().catch(() => { });
    await container.remove();

    console.log(`[UPDATE] Creating new container...`);
    const newContainer = await docker.createContainer(config);
    await newContainer.start();

    res.json({ message: 'Container recreated successfully', newId: newContainer.id });
  } catch (error: any) {
    console.error('Error recreating container:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/containers/:id/:action', requireRole('admin', 'operator'), async (req, res) => {
  const { id, action } = req.params;
  if (typeof id !== 'string' || typeof action !== 'string') {
    return res.status(400).json({ error: 'Invalid container ID or action' });
  }
  const validActions = ['start', 'stop', 'restart', 'remove'];

  if (!validActions.includes(action)) {
    return res.status(400).json({ error: 'Invalid action' });
  }

  try {
    const container = docker.getContainer(id);

    switch (action) {
      case 'start': await container.start(); break;
      case 'stop': await container.stop(); break;
      case 'restart': await container.restart(); break;
      case 'remove': await container.remove({ force: true }); break;
    }

    res.json({ message: `Container ${id} ${action}ed successfully` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- Docker Compose Endpoints ---

app.get('/api/compose/projects', async (_req, res) => {
  try {
    const containers = await docker.listContainers({ all: true });

    const projects = new Map<string, { name: string, workingDir: string }>();

    containers.forEach(container => {
      const projectName = container.Labels['com.docker.compose.project'];
      const workingDir = container.Labels['com.docker.compose.project.working_dir'];

      if (projectName && workingDir && !projects.has(projectName)) {
        projects.set(projectName, { name: projectName, workingDir });
      }
    });

    res.json(Array.from(projects.values()));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Resolve the working directory for a compose project from container labels
 */
async function getComposeWorkingDir(project: string): Promise<string | null> {
  const containers = await docker.listContainers({ all: true });
  const container = containers.find(c => c.Labels['com.docker.compose.project'] === project);
  return container?.Labels['com.docker.compose.project.working_dir'] || null;
}

app.get('/api/compose/:project/file', async (req, res) => {
  const { project } = req.params;
  if (typeof project !== 'string') {
    return res.status(400).json({ error: 'Invalid project name' });
  }

  try {
    const workingDir = await getComposeWorkingDir(project);
    if (!workingDir) {
      return res.status(404).json({ error: 'Project not found or working directory unavailable' });
    }

    const possibleFiles = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'];
    let composeFile = null;
    let filePath = '';

    for (const fileName of possibleFiles) {
      filePath = path.join(workingDir, fileName);
      if (fs.existsSync(filePath)) {
        composeFile = fs.readFileSync(filePath, 'utf8');
        break;
      }
    }

    if (!composeFile) {
      return res.status(404).json({ error: 'Compose file not found', workingDir });
    }

    res.json({ content: composeFile, filePath, workingDir });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/compose/:project/file', requireRole('admin', 'operator'), async (req, res) => {
  const { project } = req.params;
  const { content, filePath } = req.body;

  if (typeof project !== 'string') {
    return res.status(400).json({ error: 'Invalid project name' });
  }

  try {
    if (!filePath || !content) {
      return res.status(400).json({ error: 'Missing filePath or content' });
    }

    // Security: validate filePath is within the project's working directory
    const workingDir = await getComposeWorkingDir(project);
    if (!workingDir) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const resolvedPath = path.resolve(filePath);
    const resolvedWorkingDir = path.resolve(workingDir);

    if (!resolvedPath.startsWith(resolvedWorkingDir)) {
      return res.status(403).json({ error: 'Path traversal detected. File must be within the project directory.' });
    }

    fs.writeFileSync(resolvedPath, content, 'utf8');
    res.json({ message: 'Compose file updated successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/compose/:project/:action', requireRole('admin', 'operator'), async (req, res) => {
  const { project, action } = req.params;
  if (typeof project !== 'string' || typeof action !== 'string') {
    return res.status(400).json({ error: 'Invalid project or action' });
  }

  const validActions = ['up', 'down', 'restart', 'pull', 'stop', 'start'];
  if (!validActions.includes(action)) {
    return res.status(400).json({ error: 'Invalid action' });
  }

  try {
    const workingDir = await getComposeWorkingDir(project);
    if (!workingDir) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Validate working directory exists
    if (!fs.existsSync(workingDir) || !fs.statSync(workingDir).isDirectory()) {
      return res.status(400).json({ error: 'Working directory does not exist' });
    }

    // Use execFile (no shell) with docker compose (modern plugin syntax)
    const args = action === 'up'
      ? ['compose', action, '-d']
      : ['compose', action];

    console.log(`Executing: docker ${args.join(' ')} in ${workingDir}`);

    const { stdout, stderr } = await execFileAsync('docker', args, { cwd: workingDir });

    res.json({
      message: 'Command executed successfully',
      stdout,
      stderr
    });
  } catch (error: any) {
    res.status(500).json({
      error: error.message,
      stdout: error.stdout,
      stderr: error.stderr
    });
  }
});

// --- Docker Image Endpoints ---

app.get('/api/images', async (_req, res) => {
  try {
    const images = await docker.listImages();

    const formattedImages = images.map(img => ({
      Id: img.Id,
      RepoTags: img.RepoTags || ['<none>:<none>'],
      Size: img.Size,
      Created: img.Created,
      Containers: img.Containers
    }));

    res.json(formattedImages);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/images/pull', requireRole('admin', 'operator'), async (req, res) => {
  const { name, tag = 'latest' } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Image name is required' });
  }

  try {
    const imageName = `${name}:${tag}`;
    console.log(`Pulling image: ${imageName}`);

    const stream = await docker.pull(imageName);

    await new Promise((resolve, reject) => {
      docker.modem.followProgress(stream, (err: any, output: any) => {
        if (err) reject(err);
        else resolve(output);
      });
    });

    res.json({ message: `Image ${imageName} pulled successfully` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/images/:id', requireRole('admin', 'operator'), async (req, res) => {
  const { id } = req.params;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid image ID' });
  }
  const { force } = req.query;

  try {
    const image = docker.getImage(id);
    await image.remove({ force: force === 'true' });

    res.json({ message: 'Image deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- Volume Endpoints ---

app.get('/api/volumes', async (_req, res) => {
  try {
    const data = await docker.listVolumes();
    res.json(data.Volumes || []);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/volumes', requireRole('admin', 'operator'), async (req, res) => {
  const { name, driver } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Volume name is required' });
  }

  try {
    const volume = await docker.createVolume({
      Name: name,
      Driver: driver || 'local'
    });

    res.json({ message: 'Volume created successfully', name: volume.Name });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/volumes/:name', requireRole('admin', 'operator'), async (req, res) => {
  const { name } = req.params;
  if (typeof name !== 'string') {
    return res.status(400).json({ error: 'Invalid volume name' });
  }

  try {
    const volume = docker.getVolume(name);
    await volume.remove();

    res.json({ message: 'Volume deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- Network Endpoints ---

app.get('/api/networks', async (_req, res) => {
  try {
    const networks = await docker.listNetworks();
    res.json(networks);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/networks/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const network = docker.getNetwork(id);
    const info = await network.inspect();
    res.json(info);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/networks', requireRole('admin', 'operator'), async (req, res) => {
  const { name, driver, subnet } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Network name is required' });
  }

  try {
    const config: any = {
      Name: name,
      Driver: driver || 'bridge',
    };

    if (subnet) {
      config.IPAM = {
        Config: [{ Subnet: subnet }]
      };
    }

    const network = await docker.createNetwork(config);
    res.json({ message: 'Network created successfully', id: network.id });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/networks/:id', requireRole('admin', 'operator'), async (req, res) => {
  const { id } = req.params;
  if (typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid network ID' });
  }

  try {
    const network = docker.getNetwork(id);
    await network.remove();

    res.json({ message: 'Network deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- Start Server ---

httpServer.listen(port, () => {
  console.log(`Docker Manager API running on http://localhost:${port}`);
});
