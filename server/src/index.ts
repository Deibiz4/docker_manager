import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import Docker from 'dockerode';
import cors from 'cors';
import dotenv from 'dotenv';
import { authMiddleware } from './middleware.js';
import { hasUser, createUser, getUser } from './storage.js';
import { generateToken, comparePassword, verifyToken } from './auth.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 3002;

// Configurar servidor HTTP y WebSocket
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*", // En producción deberías restringir esto
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// Docker Client
const docker = new Docker({ socketPath: process.platform === 'win32' ? '//./pipe/docker_engine' : '/var/run/docker.sock' });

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

  next();
});

// --- WebSocket Terminal Logic ---
io.on('connection', (socket) => {
  console.log('Client connected to socket:', socket.id);

  socket.on('attach-terminal', async (containerId: string) => {
    try {
      console.log(`Attaching terminal to container: ${containerId}`);
      const container = docker.getContainer(containerId);

      const exec = await container.exec({
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
        Tty: true,
        Cmd: ['/bin/sh'], // Intentamos sh primero
      });

      const stream = await exec.start({
        hijack: true,
        stdin: true,
      });

      // Backend -> Client
      stream.on('data', (chunk: Buffer) => {
        socket.emit('terminal-output', chunk.toString('utf-8'));
      });

      // Client -> Backend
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
});

// --- Routes ---

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Docker Manager API is accessible' });
});

app.get('/api/info', async (req, res) => {
  try {
    const info = await docker.info();
    const version = await docker.version();
    res.json({ info, version });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/containers', async (req, res) => {
  try {
    const containers = await docker.listContainers({ all: true });
    res.json(containers);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/containers/:id/logs', async (req, res) => {
  const { id } = req.params;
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

// --- Authentication Endpoints ---

// Check if setup is required (no authentication needed)
app.get('/api/auth/status', (req, res) => {
  res.json({ setupRequired: !hasUser() });
});

// Initial setup - create first admin user (only works if no users exist)
app.post('/api/auth/setup', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    await createUser(username, password);
    res.json({ success: true, message: 'Admin user created successfully' });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// Login endpoint (no authentication needed)
app.post('/api/auth/login', async (req, res) => {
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

    const token = generateToken(username);
    res.json({ token, username });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- API Endpoints (Protected) ---

// Apply authentication middleware to all routes below
app.use('/api', authMiddleware);

// List all containers
app.get('/api/containers', async (req, res) => {
  try {
    const containers = await docker.listContainers({ all: true });
    res.json(containers);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/containers/:id/stats', async (req, res) => {
  const { id } = req.params;

  try {
    const container = docker.getContainer(id);
    const stats = await container.stats({ stream: false }) as any;

    const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
    const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
    const cpuPercent = (cpuDelta / systemDelta) * stats.cpu_stats.online_cpus * 100;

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

app.get('/api/containers/:id/inspect', async (req, res) => {
  const { id } = req.params;
  try {
    const container = docker.getContainer(id);
    const info = await container.inspect();
    res.json(info);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/containers/:id/update', async (req, res) => {
  const { id } = req.params;
  const { PortBindings, Env } = req.body;

  console.log(`[UPDATE] Request for container ${id}`);

  try {
    const container = docker.getContainer(id);
    const info = await container.inspect();

    const config = {
      name: info.Name.substring(1),
      Image: info.Config.Image,
      Env: Env || info.Config.Env,
      Labels: info.Config.Labels,
      NetworkingConfig: info.NetworkSettings ? { EndpointsConfig: info.NetworkSettings.Networks } : undefined,
      HostConfig: {
        ...info.HostConfig,
        PortBindings: PortBindings || info.HostConfig.PortBindings,
        RestartPolicy: info.HostConfig.RestartPolicy,
        Binds: info.HostConfig.Binds,
        Mounts: info.HostConfig.Mounts,
      },
      ExposedPorts: Object.keys(PortBindings || {}).reduce((acc: any, key) => {
        acc[key] = {};
        return acc;
      }, {})
    };

    await container.stop();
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

app.post('/api/containers/:id/:action', async (req, res) => {
  const { id, action } = req.params;
  try {
    const container = docker.getContainer(id);

    switch (action) {
      case 'start': await container.start(); break;
      case 'stop': await container.stop(); break;
      case 'restart': await container.restart(); break;
      case 'remove': await container.remove({ force: true }); break;
      default: return res.status(400).json({ error: 'Invalid action' });
    }

    res.json({ message: `Container ${id} ${action}ed successfully` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- Docker Compose Endpoints ---

// Get list of compose projects
app.get('/api/compose/projects', async (req, res) => {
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

// Get compose file content
app.get('/api/compose/:project/file', async (req, res) => {
  const { project } = req.params;

  try {
    const containers = await docker.listContainers({ all: true });
    const container = containers.find(c => c.Labels['com.docker.compose.project'] === project);

    if (!container) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const workingDir = container.Labels['com.docker.compose.project.working_dir'];
    if (!workingDir) {
      return res.status(404).json({ error: 'Working directory not found' });
    }

    const fs = require('fs');
    const path = require('path');

    // Try common compose file names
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

// Update compose file
app.post('/api/compose/:project/file', async (req, res) => {
  const { project } = req.params;
  const { content, filePath } = req.body;

  try {
    if (!filePath || !content) {
      return res.status(400).json({ error: 'Missing filePath or content' });
    }

    const fs = require('fs');
    fs.writeFileSync(filePath, content, 'utf8');

    res.json({ message: 'Compose file updated successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Execute compose command
app.post('/api/compose/:project/:action', async (req, res) => {
  const { project, action } = req.params;

  const validActions = ['up', 'down', 'restart', 'pull', 'stop', 'start'];
  if (!validActions.includes(action)) {
    return res.status(400).json({ error: 'Invalid action' });
  }

  try {
    const containers = await docker.listContainers({ all: true });
    const container = containers.find(c => c.Labels['com.docker.compose.project'] === project);

    if (!container) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const workingDir = container.Labels['com.docker.compose.project.working_dir'];
    if (!workingDir) {
      return res.status(404).json({ error: 'Working directory not found' });
    }

    const { exec } = require('child_process');
    const util = require('util');
    const execPromise = util.promisify(exec);

    const command = action === 'up'
      ? `docker-compose up -d`
      : `docker-compose ${action}`;

    console.log(`Executing: ${command} in ${workingDir}`);

    const { stdout, stderr } = await execPromise(command, { cwd: workingDir });

    res.json({
      message: `Command executed successfully`,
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

// List all images
app.get('/api/images', async (req, res) => {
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

// Pull image
app.post('/api/images/pull', async (req, res) => {
  const { name, tag = 'latest' } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Image name is required' });
  }

  try {
    const imageName = `${name}:${tag}`;
    console.log(`Pulling image: ${imageName}`);

    const stream = await docker.pull(imageName);

    // Wait for pull to complete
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

// Delete image
app.delete('/api/images/:id', async (req, res) => {
  const { id } = req.params;
  const { force } = req.query;

  try {
    const image = docker.getImage(id);
    await image.remove({ force: force === 'true' });

    res.json({ message: 'Image deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Importante: Usar httpServer.listen en lugar de app.listen
httpServer.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
