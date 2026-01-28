# Docker Manager

A modern, secure web interface for managing Docker containers, images, and compose files. Built with React, Node.js, and Dockerode.

![Dashboard Preview](client/public/vite.svg) (*Add a real screenshot here*)

## Features

- **Container Management**: Start, stop, restart, and remove containers. View logs in real-time.
- **Image Management**: Pull, search, and delete Docker images.
- **Docker Compose**: View and manage docker-compose projects (Up/Down/Restart/Pull).
- **Web Terminal**: Secure, fully functional web-based terminal for container interaction.
- **System Stats**: Real-time monitoring of CPU, Memory, and Disk usage.
- **Secure Authentication**: 
  - JWT-based authentication for API and WebSockets.
  - Setup wizard for initial admin account creation.
  - Persistent user sessions.
- **Dark/Light Mode**: Fully responsive UI with theme support.

## Tech Stack

- **Frontend**: React (Vite), TypeScript, Tailwind CSS, Lucide Icons, xterm.js.
- **Backend**: Node.js, Express, Socket.IO, Dockerode.
- **Security**: bcrypt for password hashing, JWT for session management.
- **DevOps**: Docker, Docker Compose for orchestration.

## Prerequisites

- Docker Engine >= 20.10
- Docker Compose >= 2.0

## Installation & Deployment

### 1. Clone the repository
```bash
git clone https://github.com/YOUR_USERNAME/docker-manager.git
cd docker-manager
```

### 2. Deploy with Docker Compose
The easiest way to run the application is using the included `docker-compose.yml` file.

```bash
docker-compose up -d --build
```

This will start:
- **Backend** on port `3002`
- **Frontend** on port `80` (mapped to host port `80` or as configured)

### 3. Initial Setup
1. Open your browser and navigate to `http://localhost`.
2. You will be greeted by the **Setup Wizard**.
3. Create your **Admin Account** (Username & Password).
4. You will be automatically logged in to the dashboard.

## Development

### Backend
```bash
cd server
npm install
npm run dev
```

### Frontend
```bash
cd client
npm install
npm run dev
```

## Security Note
This application mounts the Docker socket (`/var/run/docker.sock`) to manage containers. Ensure you only deploy this in a trusted environment or behind a secure VPN/Reverse Proxy if exposing it to the internet.

## License
MIT
