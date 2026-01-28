import { useState, useEffect } from 'react';
import { X, FileCode, Save, Play, Square, RotateCcw, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { authenticatedFetch } from '../utils/apiClient';

interface ComposeModalProps {
    projectName: string | null;
    isOpen: boolean;
    onClose: () => void;
}

export default function ComposeModal({ projectName, isOpen, onClose }: ComposeModalProps) {
    const [composeContent, setComposeContent] = useState('');
    const [filePath, setFilePath] = useState('');
    const [loading, setLoading] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [originalContent, setOriginalContent] = useState('');
    const [executing, setExecuting] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen && projectName) {
            fetchComposeFile();
        }
    }, [isOpen, projectName]);

    const fetchComposeFile = async () => {
        setLoading(true);
        try {
            const res = await authenticatedFetch(`/api/compose/${projectName}/file`);
            const data = await res.json();

            if (res.ok) {
                setComposeContent(data.content);
                setOriginalContent(data.content);
                setFilePath(data.filePath);
            } else {
                toast.error(`Error: ${data.error}\nWorking Dir: ${data.workingDir || 'Unknown'}`);
            }
        } catch (error) {
            console.error('Error fetching compose file:', error);
            toast.error('Failed to load compose file');
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        try {
            const res = await authenticatedFetch(`/api/compose/${projectName}/file`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content: composeContent, filePath })
            });

            const data = await res.json();

            if (res.ok) {
                setOriginalContent(composeContent);
                setIsEditing(false);
                toast.success('Compose file saved successfully!');
            } else {
                toast.error(`Error: ${data.error}`);
            }
        } catch (error) {
            console.error('Error saving compose file:', error);
            toast.error('Failed to save compose file');
        }
    };

    const executeAction = async (action: string) => {
        if (!confirm(`Are you sure you want to run "docker-compose ${action}" on ${projectName}?`)) {
            return;
        }

        setExecuting(action);
        try {
            const res = await authenticatedFetch(`/api/compose/${projectName}/${action}`, {
                method: 'POST'
            });

            const data = await res.json();

            if (res.ok) {
                toast.success(`Success! ${data.stdout || data.message}`);
            } else {
                toast.error(`Error: ${data.error}\n${data.stderr || ''}`);
            }
        } catch (error: any) {
            toast.error(`Failed to execute command: ${error.message}`);
        } finally {
            setExecuting(null);
        }
    };

    const handleCancel = () => {
        setComposeContent(originalContent);
        setIsEditing(false);
    };

    if (!isOpen || !projectName) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex justify-center items-center z-50 backdrop-blur-sm">
            <div className="bg-card w-[90%] h-[85%] rounded-xl shadow-2xl flex flex-col border border-border">
                <div className="flex justify-between items-center p-4 border-b">
                    <div className="flex items-center gap-3">
                        <FileCode className="w-6 h-6 text-primary" />
                        <div>
                            <h2 className="text-xl font-bold">Docker Compose</h2>
                            <p className="text-sm text-muted-foreground">{projectName}</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-muted-foreground hover:text-foreground p-1 rounded-full hover:bg-secondary/80 transition-colors"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Action Bar */}
                <div className="flex justify-between items-center p-3 border-b bg-secondary/30">
                    <div className="flex gap-2">
                        <button
                            onClick={() => executeAction('up')}
                            disabled={!!executing}
                            className="flex items-center gap-2 px-3 py-1.5 bg-green-500/10 text-green-600 rounded hover:bg-green-500/20 transition-colors text-sm font-medium disabled:opacity-50"
                        >
                            <Play className="w-4 h-4" /> {executing === 'up' ? 'Starting...' : 'Up'}
                        </button>
                        <button
                            onClick={() => executeAction('down')}
                            disabled={!!executing}
                            className="flex items-center gap-2 px-3 py-1.5 bg-red-500/10 text-red-600 rounded hover:bg-red-500/20 transition-colors text-sm font-medium disabled:opacity-50"
                        >
                            <Square className="w-4 h-4" /> {executing === 'down' ? 'Stopping...' : 'Down'}
                        </button>
                        <button
                            onClick={() => executeAction('restart')}
                            disabled={!!executing}
                            className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/10 text-blue-600 rounded hover:bg-blue-500/20 transition-colors text-sm font-medium disabled:opacity-50"
                        >
                            <RotateCcw className="w-4 h-4" /> {executing === 'restart' ? 'Restarting...' : 'Restart'}
                        </button>
                        <button
                            onClick={() => executeAction('pull')}
                            disabled={!!executing}
                            className="flex items-center gap-2 px-3 py-1.5 bg-purple-500/10 text-purple-600 rounded hover:bg-purple-500/20 transition-colors text-sm font-medium disabled:opacity-50"
                        >
                            <Download className="w-4 h-4" /> {executing === 'pull' ? 'Pulling...' : 'Pull'}
                        </button>
                    </div>

                    <div className="flex gap-2">
                        {isEditing ? (
                            <>
                                <button
                                    onClick={handleCancel}
                                    className="px-3 py-1.5 rounded hover:bg-secondary transition-colors text-sm"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSave}
                                    className="flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded hover:opacity-90 transition-opacity text-sm font-medium"
                                >
                                    <Save className="w-4 h-4" /> Save
                                </button>
                            </>
                        ) : (
                            <button
                                onClick={() => setIsEditing(true)}
                                className="px-3 py-1.5 bg-secondary rounded hover:bg-secondary/80 transition-colors text-sm font-medium"
                            >
                                Edit
                            </button>
                        )}
                    </div>
                </div>

                {/* File Content */}
                <div className="flex-1 overflow-auto p-4 bg-black/5">
                    {loading ? (
                        <div className="text-center py-10">Loading compose file...</div>
                    ) : (
                        <textarea
                            value={composeContent}
                            onChange={(e) => setComposeContent(e.target.value)}
                            readOnly={!isEditing}
                            className="w-full h-full font-mono text-sm bg-transparent border-none outline-none resize-none"
                            spellCheck={false}
                        />
                    )}
                </div>

                {/* Footer */}
                <div className="p-3 border-t flex justify-between text-xs text-muted-foreground">
                    <span>{filePath}</span>
                    <span>{composeContent.split('\n').length} lines</span>
                </div>
            </div>
        </div>
    );
}
