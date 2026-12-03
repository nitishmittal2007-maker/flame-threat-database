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
    window.google?.accounts?.id?.disableAutoSelect?.();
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

  const login = useCallback(async (email, password) => {
    const { token, user } = await AuthAPI.login(email, password);
    tokenStore.set(token);
    setUser(user);
  }, []);

  const loginWithGoogle = useCallback(async (credential) => {
    const data = await AuthAPI.googleLogin(credential);
    if (data?.requiresLinking) return data;
    tokenStore.set(data.token);
    setUser(data.user);
    return data;
  }, []);

  const linkGoogleAccount = useCallback(async (credential, password) => {
    const data = await AuthAPI.googleLink(credential, password);
    tokenStore.set(data.token);
    setUser(data.user);
    return data;
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      loginWithGoogle,
      linkGoogleAccount,
      logout,
      isAdmin: user?.role === 'administrator',
    }),
    [user, loading, login, loginWithGoogle, linkGoogleAccount, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
