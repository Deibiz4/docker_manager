const API_BASE_URL = 'http://localhost:3002'; // In production this might be relative or configurable

export async function authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const token = localStorage.getItem('docker_manager_token');

    const headers = new Headers(options.headers || {});

    if (token) {
        headers.append('Authorization', `Bearer ${token}`);
    }

    // Add default content-type if not present and using a method that sends data
    if (!headers.has('Content-Type') && (options.method === 'POST' || options.method === 'PUT')) {
        headers.append('Content-Type', 'application/json');
    }

    const config: RequestInit = {
        ...options,
        headers
    };

    // Handle relative URLs
    const fullUrl = url.startsWith('http') ? url : `${API_BASE_URL}${url}`;

    try {
        const response = await fetch(fullUrl, config);

        if (response.status === 401) {
            // Token expired or invalid
            localStorage.removeItem('docker_manager_token');
            localStorage.removeItem('docker_manager_user');
            window.location.reload(); // Force reload to trigger auth flow
            throw new Error('Unauthorized');
        }

        return response;
    } catch (error) {
        throw error;
    }
}
