import { useEffect, useRef } from 'react';
import { X, Terminal as TerminalIcon } from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { io } from 'socket.io-client';
import '@xterm/xterm/css/xterm.css';

interface TerminalModalProps {
    container: { Id: string; Names: string[] } | null;
    isOpen: boolean;
    onClose: () => void;
}

export default function TerminalModal({ container, isOpen, onClose }: TerminalModalProps) {
    const terminalRef = useRef<HTMLDivElement>(null);
    const xtermRef = useRef<Terminal | null>(null);

    useEffect(() => {
        if (!isOpen || !container || !terminalRef.current) return;

        // Initialize Socket with Auth
        const token = localStorage.getItem('docker_manager_token');
        const newSocket = io('http://localhost:3002', {
            auth: {
                token: token
            }
        });

        // Initialize xterm
        const term = new Terminal({
            cursorBlink: true,
            theme: {
                background: '#1e1e1e',
                foreground: '#f0f0f0',
            },
            fontFamily: 'Menlo, Monaco, "Courier New", monospace',
            fontSize: 14,
        });

        const fitAddon = new FitAddon();
        term.loadAddon(fitAddon);
        term.open(terminalRef.current);
        fitAddon.fit();
        xtermRef.current = term;

        // Connect Logic
        newSocket.emit('attach-terminal', container.Id);

        newSocket.on('terminal-output', (data) => {
            term.write(data);
        });

        newSocket.on('terminal-error', (err) => {
            term.write(`\r\n\x1b[31mError: ${err}\x1b[0m\r\n`);
        });

        term.onData((data) => {
            newSocket.emit('terminal-input', data);
        });

        // Handle resize
        const handleResize = () => {
            fitAddon.fit();
            newSocket.emit('terminal-resize', { cols: term.cols, rows: term.rows });
        };
        window.addEventListener('resize', handleResize);

        // Initial Focus
        term.focus();

        return () => {
            newSocket.disconnect();
            term.dispose();
            window.removeEventListener('resize', handleResize);
            xtermRef.current = null;
        };
    }, [isOpen, container]);

    if (!isOpen || !container) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex justify-center items-center z-50 backdrop-blur-sm">
            <div className="bg-card w-[90%] h-[80%] rounded-xl shadow-2xl flex flex-col border border-border">
                <div className="flex justify-between items-center p-4 border-b">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <TerminalIcon className="w-5 h-5 text-primary" />
                        Terminal: <span className="text-primary font-mono">{container.Names[0].replace('/', '')}</span>
                    </h2>
                    <button
                        onClick={onClose}
                        className="text-muted-foreground hover:text-foreground p-1 rounded-full hover:bg-secondary/80 transition-colors"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>

                <div className="flex-1 p-4 bg-[#1e1e1e] overflow-hidden rounded-b-xl relative">
                    <div ref={terminalRef} className="h-full w-full" />
                </div>
            </div>
        </div>
    );
}
