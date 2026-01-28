import { X, Terminal } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { authenticatedFetch } from '../utils/apiClient';

interface LogsModalProps {
    container: any;
    isOpen: boolean;
    onClose: () => void;
}

export default function LogsModal({ container, isOpen, onClose }: LogsModalProps) {
    const [logs, setLogs] = useState<string>('');
    const [loading, setLoading] = useState(false);
    const [autoScroll, setAutoScroll] = useState(true);
    const logsEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (isOpen && container) {
            fetchLogs();
        }
    }, [isOpen, container]);

    useEffect(() => {
        if (autoScroll && logsEndRef.current) {
            logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [logs, autoScroll]);

    const fetchLogs = async () => {
        setLoading(true);
        try {
            const response = await authenticatedFetch(`/api/containers/${container.Id}/logs?tail=500`);
            const text = await response.text();
            setLogs(text);
        } catch (error) {
            console.error('Error fetching logs:', error);
            setLogs('Error loading logs');
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-card text-card-foreground rounded-xl w-full max-w-5xl shadow-xl border flex flex-col max-h-[85vh]">
                <div className="flex justify-between items-center p-6 border-b">
                    <div className="flex items-center gap-3">
                        <Terminal className="w-6 h-6 text-primary" />
                        <div>
                            <h2 className="text-2xl font-bold">Container Logs</h2>
                            <p className="text-sm text-muted-foreground">{container?.Names[0].replace('/', '')}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1 hover:bg-secondary rounded-full">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-4 border-b flex gap-2 items-center">
                    <button
                        onClick={fetchLogs}
                        disabled={loading}
                        className="px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50 text-sm font-medium"
                    >
                        {loading ? 'Loading...' : 'Refresh'}
                    </button>
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                            type="checkbox"
                            checked={autoScroll}
                            onChange={(e) => setAutoScroll(e.target.checked)}
                            className="rounded"
                        />
                        Auto-scroll
                    </label>
                </div>

                <div className="flex-1 overflow-auto p-4 bg-black/5">
                    <pre className="font-mono text-xs whitespace-pre-wrap break-words">
                        {logs || (loading ? 'Loading logs...' : 'No logs available')}
                        <div ref={logsEndRef} />
                    </pre>
                </div>

                <div className="p-4 border-t flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 rounded-lg hover:bg-secondary transition-colors font-medium"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}
