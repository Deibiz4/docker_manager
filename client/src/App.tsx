import { useState, useEffect } from 'react';
import ContainerList from './components/ContainerList';
import { LoginPage } from './components/LoginPage';
import { SetupPage } from './components/SetupPage';
import { Toaster } from 'react-hot-toast';
import { useAuth } from './context/AuthContext';
import { Loader2 } from 'lucide-react';

const API_BASE_URL = 'http://localhost:3002';

function App() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [checkingSetup, setCheckingSetup] = useState(true);

  // Check if setup is required
  useEffect(() => {
    const checkSetupStatus = async () => {
      try {
        // Use standard fetch here as this endpoint is public
        const res = await fetch(`${API_BASE_URL}/api/auth/status`);
        const data = await res.json();
        setSetupRequired(data.setupRequired);
      } catch (error) {
        console.error('Error checking setup status:', error);
      } finally {
        setCheckingSetup(false);
      }
    };

    checkSetupStatus();
  }, []);

  if (authLoading || checkingSetup) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // If setup is required, show setup page
  if (setupRequired) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Toaster position="top-right" />
        <SetupPage onSetupComplete={() => setSetupRequired(false)} />
      </div>
    );
  }

  // If not authenticated, show login page
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Toaster position="top-right" />
        <LoginPage />
      </div>
    );
  }

  // Main application
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: {
            background: 'var(--background)',
            color: 'var(--foreground)',
            border: '1px solid var(--border)',
          },
        }}
      />
      <ContainerList />
    </div>
  );
}

export default App;
