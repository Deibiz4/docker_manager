import { Activity, HardDrive } from 'lucide-react';
import { useContainerStats } from '../context/StatsContext';
import { formatBytes } from '../utils/format';

interface ContainerStatsProps {
    containerId: string;
    isRunning: boolean;
}

export default function ContainerStats({ containerId, isRunning }: ContainerStatsProps) {
    const stats = useContainerStats(containerId);

    if (!isRunning) {
        return (
            <div className="text-xs text-muted-foreground italic">
                Container stopped
            </div>
        );
    }

    if (!stats) {
        return <div className="text-xs text-muted-foreground">Loading stats...</div>;
    }

    return (
        <div className="space-y-2 text-xs">
            {/* CPU */}
            <div className="flex items-center gap-2">
                <Activity className="w-3 h-3 text-blue-500" />
                <div className="flex-1">
                    <div className="flex justify-between mb-1">
                        <span className="text-muted-foreground">CPU</span>
                        <span className="font-medium">{stats.cpu}%</span>
                    </div>
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                        <div
                            className="h-full bg-blue-500 transition-all duration-300"
                            style={{ width: `${Math.min(parseFloat(stats.cpu), 100)}%` }}
                        />
                    </div>
                </div>
            </div>

            {/* Memory */}
            <div className="flex items-center gap-2">
                <HardDrive className="w-3 h-3 text-green-500" />
                <div className="flex-1">
                    <div className="flex justify-between mb-1">
                        <span className="text-muted-foreground">RAM</span>
                        <span className="font-medium">
                            {formatBytes(stats.memory.usage)} / {formatBytes(stats.memory.limit)}
                        </span>
                    </div>
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                        <div
                            className="h-full bg-green-500 transition-all duration-300"
                            style={{ width: `${Math.min(parseFloat(stats.memory.percent), 100)}%` }}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
