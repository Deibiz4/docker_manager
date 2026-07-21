import React, { createContext, useContext, useEffect, useRef, useState, useMemo, type ReactNode } from 'react';
import { authenticatedFetch } from '../utils/apiClient';

interface ContainerStatsData {
    cpu: string;
    memory: {
        usage: number;
        limit: number;
        percent: string;
    };
    network: {
        input: number;
        output: number;
    };
}

interface StatsContextType {
    stats: Map<string, ContainerStatsData>;
    totalStats: { cpu: number; memUsage: number; memLimit: number };
}

const StatsContext = createContext<StatsContextType>({
    stats: new Map(),
    totalStats: { cpu: 0, memUsage: 0, memLimit: 0 }
});

interface StatsProviderProps {
    children: ReactNode;
    runningContainerIds: string[];
}

export const StatsProvider: React.FC<StatsProviderProps> = ({ children, runningContainerIds }) => {
    const [stats, setStats] = useState<Map<string, ContainerStatsData>>(new Map());
    const idsRef = useRef<string[]>([]);

    // Only update the ref when the actual IDs change (not array reference)
    const idsKey = runningContainerIds.sort().join(',');

    useEffect(() => {
        idsRef.current = runningContainerIds;
    }, [idsKey]);

    useEffect(() => {
        if (runningContainerIds.length === 0) {
            setStats(new Map());
            return;
        }

        const fetchAllStats = async () => {
            const currentIds = idsRef.current;
            const results = await Promise.all(
                currentIds.map(id =>
                    authenticatedFetch(`/api/containers/${id}/stats`)
                        .then(res => res.json())
                        .then(data => ({ id, data }))
                        .catch(() => ({ id, data: null }))
                )
            );

            const newStats = new Map<string, ContainerStatsData>();
            results.forEach(({ id, data }) => {
                if (data) newStats.set(id, data);
            });
            setStats(newStats);
        };

        fetchAllStats();
        const interval = setInterval(fetchAllStats, 5000);
        return () => clearInterval(interval);
    }, [idsKey]);

    const totalStats = useMemo(() => {
        let cpu = 0;
        let memUsage = 0;
        let memLimit = 0;

        stats.forEach(stat => {
            cpu += parseFloat(stat.cpu);
            memUsage += stat.memory.usage;
            memLimit = Math.max(memLimit, stat.memory.limit);
        });

        return { cpu, memUsage, memLimit };
    }, [stats]);

    return (
        <StatsContext.Provider value={{ stats, totalStats }}>
            {children}
        </StatsContext.Provider>
    );
};

export const useStats = () => useContext(StatsContext);

export const useContainerStats = (containerId: string) => {
    const { stats } = useStats();
    return stats.get(containerId) || null;
};
