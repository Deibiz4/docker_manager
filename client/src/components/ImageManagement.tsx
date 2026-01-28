import { useState, useEffect } from 'react';
import { Download, Trash2, RefreshCw, Search, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import { authenticatedFetch } from '../utils/apiClient';

interface DockerImage {
    Id: string;
    RepoTags: string[];
    Size: number;
    Created: number;
    Containers: number;
}

export default function ImageManagement() {
    const [images, setImages] = useState<DockerImage[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [pullName, setPullName] = useState('');
    const [pullTag, setPullTag] = useState('latest');
    const [pulling, setPulling] = useState(false);

    useEffect(() => {
        fetchImages();
    }, []);

    const fetchImages = async () => {
        setLoading(true);
        try {
            const res = await authenticatedFetch('/api/images');
            const data = await res.json();
            setImages(data);
        } catch (error) {
            console.error('Error fetching images:', error);
            toast.error('Failed to load images');
        } finally {
            setLoading(false);
        }
    };

    const handlePull = async () => {
        if (!pullName.trim()) {
            toast.error('Please enter an image name');
            return;
        }

        setPulling(true);
        try {
            const res = await authenticatedFetch('/api/images/pull', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: pullName, tag: pullTag })
            });

            const data = await res.json();

            if (res.ok) {
                toast.success(data.message);
                setPullName('');
                setPullTag('latest');
                fetchImages();
            } else {
                toast.error(`Error: ${data.error}`);
            }
        } catch (error: any) {
            toast.error(`Failed to pull image: ${error.message}`);
        } finally {
            setPulling(false);
        }
    };

    const handleDelete = async (id: string, repoTag: string) => {
        if (!confirm(`Are you sure you want to delete ${repoTag}?`)) {
            return;
        }

        try {
            const res = await authenticatedFetch(`/api/images/${id}?force=true`, {
                method: 'DELETE'
            });

            const data = await res.json();

            if (res.ok) {
                toast.success('Image deleted successfully');
                fetchImages();
            } else {
                toast.error(`Error: ${data.error}`);
            }
        } catch (error: any) {
            toast.error(`Failed to delete image: ${error.message}`);
        }
    };

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    };

    const formatDate = (timestamp: number) => {
        return new Date(timestamp * 1000).toLocaleDateString();
    };

    const filteredImages = images.filter(img =>
        img.RepoTags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <Package className="w-8 h-8 text-primary" />
                    <div>
                        <h2 className="text-2xl font-bold">Docker Images</h2>
                        <p className="text-sm text-muted-foreground">{images.length} images</p>
                    </div>
                </div>
                <button
                    onClick={fetchImages}
                    className="p-2 bg-secondary rounded-lg hover:bg-secondary/80 transition-colors"
                    title="Refresh"
                >
                    <RefreshCw className="w-5 h-5" />
                </button>
            </div>

            {/* Pull Section */}
            <div className="bg-card rounded-xl border p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Download className="w-5 h-5 text-primary" />
                    Pull New Image
                </h3>
                <div className="flex gap-2">
                    <input
                        type="text"
                        placeholder="Image name (e.g., nginx, redis)"
                        value={pullName}
                        onChange={(e) => setPullName(e.target.value)}
                        className="flex-1 bg-secondary px-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                        disabled={pulling}
                    />
                    <input
                        type="text"
                        placeholder="Tag"
                        value={pullTag}
                        onChange={(e) => setPullTag(e.target.value)}
                        className="w-24 bg-secondary px-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                        disabled={pulling}
                    />
                    <button
                        onClick={handlePull}
                        disabled={pulling}
                        className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity font-medium disabled:opacity-50 flex items-center gap-2"
                    >
                        <Download className="w-4 h-4" />
                        {pulling ? 'Pulling...' : 'Pull'}
                    </button>
                </div>
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                    type="text"
                    placeholder="Search images..."
                    className="w-full bg-secondary pl-10 pr-4 py-2 rounded-lg text-sm border border-transparent focus:border-primary focus:outline-none"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>

            {/* Images Table */}
            <div className="bg-card rounded-xl border overflow-hidden">
                {loading ? (
                    <div className="p-8 text-center text-muted-foreground">Loading images...</div>
                ) : filteredImages.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">No images found</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-secondary/50 border-b">
                                <tr>
                                    <th className="text-left p-3 text-sm font-semibold">Repository</th>
                                    <th className="text-left p-3 text-sm font-semibold">Tag</th>
                                    <th className="text-left p-3 text-sm font-semibold">Size</th>
                                    <th className="text-left p-3 text-sm font-semibold">Created</th>
                                    <th className="text-left p-3 text-sm font-semibold">ID</th>
                                    <th className="text-right p-3 text-sm font-semibold">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredImages.map((image) => {
                                    const [repo, tag] = image.RepoTags[0].split(':');
                                    return (
                                        <tr key={image.Id} className="border-b hover:bg-secondary/30 transition-colors">
                                            <td className="p-3 text-sm font-medium">{repo}</td>
                                            <td className="p-3 text-sm">
                                                <span className="px-2 py-1 bg-primary/10 text-primary rounded text-xs font-mono">
                                                    {tag}
                                                </span>
                                            </td>
                                            <td className="p-3 text-sm text-muted-foreground">{formatBytes(image.Size)}</td>
                                            <td className="p-3 text-sm text-muted-foreground">{formatDate(image.Created)}</td>
                                            <td className="p-3 text-xs font-mono text-muted-foreground">
                                                {image.Id.replace('sha256:', '').substring(0, 12)}
                                            </td>
                                            <td className="p-3">
                                                <div className="flex justify-end gap-2">
                                                    <button
                                                        onClick={() => handleDelete(image.Id, image.RepoTags[0])}
                                                        className="p-1.5 rounded-lg bg-red-500/10 text-red-600 hover:bg-red-500/20 transition-colors"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
