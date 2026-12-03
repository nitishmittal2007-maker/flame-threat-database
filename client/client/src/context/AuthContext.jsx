import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AuthAPI, tokenStore } from '../services/api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  // Restore session from saved token
  useEffect(() => {
    if (!tokenStore.get()) return;
    AuthAPI.me().then(setUser).catch(logout).finally(() => setLoading(false));
  }, [logout]);

  // Axios interceptor fires this when the token expires
  useEffect(() => {
    window.addEventListener('flame:unauthorized', logout);
    return () => window.removeEventListener('flame:unauthorized', logout);
  }, [logout]);

  const login = async (email, password) => {
    const { token, user } = await AuthAPI.login(email, password);
    tokenStore.set(token);
    setUser(user);
  };

  const value = useMemo(
    () => ({ user, loading, login, logout, isAdmin: user?.role === 'administrator' }),
    [user, loading, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
