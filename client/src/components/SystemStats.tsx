import { Activity, HardDrive, Server } from 'lucide-react';
import { useStats } from '../context/StatsContext';
import { formatBytes } from '../utils/format';

interface SystemStatsProps {
    containers: any[];
}

export default function SystemStats({ containers }: SystemStatsProps) {
    const { totalStats } = useStats();

    const runningCount = containers.filter(c => c.State === 'running').length;
    const totalCount = containers.length;
    const memPercent = totalStats.memLimit > 0 ? (totalStats.memUsage / totalStats.memLimit) * 100 : 0;

    return (
        <div className="bg-card border rounded-xl p-6 shadow-sm mb-6">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                    <Server className="w-6 h-6 text-primary" />
                    <div>
                        <h2 className="text-lg font-semibold">System Overview</h2>
                        <p className="text-sm text-muted-foreground">
                            {runningCount} of {totalCount} containers running
                        </p>
                    </div>
                </div>
            </div>

            {runningCount === 0 ? (
                <div className="text-center py-4 text-muted-foreground">
                    No containers running
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* CPU */}
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <Activity className="w-4 h-4 text-blue-500" />
                            <span className="text-sm font-medium">Total CPU Usage</span>
                        </div>
                        <div className="flex justify-between text-sm mb-2">
                            <span className="text-muted-foreground">Combined usage</span>
                            <span className="font-semibold text-lg">{totalStats.cpu.toFixed(2)}%</span>
                        </div>
                        <div className="h-3 bg-secondary rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-blue-500 to-blue-400 transition-all duration-500"
                                style={{ width: `${Math.min(totalStats.cpu, 100)}%` }}
                            />
                        </div>
                    </div>

                    {/* Memory */}
                    <div className="space-y-2">
                        <div className="flex items-center gap-2">
                            <HardDrive className="w-4 h-4 text-green-500" />
                            <span className="text-sm font-medium">Total Memory Usage</span>
                        </div>
                        <div className="flex justify-between text-sm mb-2">
                            <span className="text-muted-foreground">
                                {formatBytes(totalStats.memUsage)} / {formatBytes(totalStats.memLimit)}
                            </span>
                            <span className="font-semibold text-lg">{memPercent.toFixed(1)}%</span>
                        </div>
                        <div className="h-3 bg-secondary rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-green-500 to-green-400 transition-all duration-500"
                                style={{ width: `${Math.min(memPercent, 100)}%` }}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
