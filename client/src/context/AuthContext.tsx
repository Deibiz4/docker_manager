import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';

export type UserRole = 'admin' | 'operator' | 'viewer';

interface AuthContextType {
    isAuthenticated: boolean;
    token: string | null;
    username: string | null;
    role: UserRole | null;
    loading: boolean;
    login: (token: string, username: string, role: UserRole) => void;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
    const [token, setToken] = useState<string | null>(null);
    const [username, setUsername] = useState<string | null>(null);
    const [role, setRole] = useState<UserRole | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    useEffect(() => {
        const storedToken = localStorage.getItem('docker_manager_token');
        const storedUser = localStorage.getItem('docker_manager_user');

        if (storedToken && storedUser) {
            // Validate token with the server
            fetch('/api/auth/verify', {
                headers: { 'Authorization': `Bearer ${storedToken}` }
            })
                .then(res => {
                    if (res.ok) {
                        return res.json();
                    }
                    throw new Error('Token invalid');
                })
                .then(data => {
                    setToken(storedToken);
                    setUsername(data.username);
                    setRole(data.role);
                    setIsAuthenticated(true);
                    // Update stored role in case it changed server-side
                    localStorage.setItem('docker_manager_role', data.role);
                })
                .catch(() => {
                    // Token expired or invalid - clear storage
                    localStorage.removeItem('docker_manager_token');
                    localStorage.removeItem('docker_manager_user');
                    localStorage.removeItem('docker_manager_role');
                })
                .finally(() => {
                    setLoading(false);
                });
        } else {
            setLoading(false);
        }
    }, []);

    const login = (newToken: string, newUsername: string, newRole: UserRole) => {
        localStorage.setItem('docker_manager_token', newToken);
        localStorage.setItem('docker_manager_user', newUsername);
        localStorage.setItem('docker_manager_role', newRole);
        setToken(newToken);
        setUsername(newUsername);
        setRole(newRole);
        setIsAuthenticated(true);
    };

    const logout = () => {
        localStorage.removeItem('docker_manager_token');
        localStorage.removeItem('docker_manager_user');
        localStorage.removeItem('docker_manager_role');
        setToken(null);
        setUsername(null);
        setRole(null);
        setIsAuthenticated(false);
    };

    return (
        <AuthContext.Provider value={{ isAuthenticated, token, username, role, loading, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
