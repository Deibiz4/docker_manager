import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';

interface AuthContextType {
    isAuthenticated: boolean;
    token: string | null;
    username: string | null;
    loading: boolean;
    login: (token: string, username: string) => void;
    logout: () => void;
    checkAuthStatus: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
    const [token, setToken] = useState<string | null>(null);
    const [username, setUsername] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    useEffect(() => {
        const storedToken = localStorage.getItem('docker_manager_token');
        const storedUser = localStorage.getItem('docker_manager_user');

        if (storedToken && storedUser) {
            setToken(storedToken);
            setUsername(storedUser);
            setIsAuthenticated(true);
        }
        setLoading(false);
    }, []);

    const login = (newToken: string, newUsername: string) => {
        localStorage.setItem('docker_manager_token', newToken);
        localStorage.setItem('docker_manager_user', newUsername);
        setToken(newToken);
        setUsername(newUsername);
        setIsAuthenticated(true);
    };

    const logout = () => {
        localStorage.removeItem('docker_manager_token');
        localStorage.removeItem('docker_manager_user');
        setToken(null);
        setUsername(null);
        setIsAuthenticated(false);
    };

    const checkAuthStatus = async (): Promise<boolean> => {
        // You could add a token validation endpoint check here if needed
        return !!token;
    };

    return (
        <AuthContext.Provider value={{ isAuthenticated, token, username, loading, login, logout, checkAuthStatus }}>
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
