import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { trackAdminAction } from '@lpu-events/shared';

export interface AdminProfile {
  id: string;
  display_name: string;
  email: string;
  is_super_admin: boolean;
  is_head_admin?: boolean;
  org_id: string | null;
  org_name: string | null;
  org_role: string | null;
}

export interface AuthContextType {
  session: any;
  user: any;
  profile: AdminProfile | null;
  loading: boolean;
  signInWithOtp: (email: string) => Promise<{ error: any }>;
  verifyOtp: (email: string, token: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const initialAuthDoneRef = React.useRef(false);

  const fetchProfile = async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      return;
    }
    try {
      const { data, error } = await supabase.rpc('get_current_admin_profile');
      if (error) {
        console.error('Error fetching admin profile:', error);
      } else if (data) {
        setProfile((prev) => {
          if (prev && JSON.stringify(prev) === JSON.stringify(data)) return prev;
          return data as AdminProfile;
        });
      }
    } catch (err) {
      console.error('Failed to get profile:', err);
    }
  };

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        await fetchProfile(session.user.id);
      }
      initialAuthDoneRef.current = true;
      setLoading(false);
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, currentSession) => {
      setSession(currentSession);
      if (currentSession?.user) {
        if (event === 'SIGNED_IN') {
          // If initial auth is not done yet (cold boot sign-in), resolve initial profile loading
          if (!initialAuthDoneRef.current) {
            setLoading(true);
            await fetchProfile(currentSession.user.id);
            setLoading(false);
            initialAuthDoneRef.current = true;
          } else {
            // Tab return, token refresh, or cross-tab session update:
            // ALWAYS update silently in the background without triggering full-screen loading spinners
            // or unmounting the application dashboard.
            await fetchProfile(currentSession.user.id);
          }
          trackAdminAction('auth_login_success', { success: true });
          supabase.rpc('admin_record_auth_audit', {
            p_action: 'LOGIN',
            p_reason: 'User session verified',
            p_metadata: { user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null }
          }).then(({ error: rpcErr }) => {
            if (rpcErr) console.warn('Auth audit error:', rpcErr);
          });
        } else {
          // Token refreshed / window focus / tab switch: update quietly in background without unmounting or reloading UI
          await fetchProfile(currentSession.user.id);
        }
      } else {
        setProfile(null);
        setLoading(false);
        if (event === 'SIGNED_OUT') {
          initialAuthDoneRef.current = false;
          try {
            sessionStorage.removeItem('lpu_organizer_active_tab');
            sessionStorage.removeItem('lpu_superadmin_active_tab');
            sessionStorage.removeItem('lpu_headadmin_active_tab');
          } catch (e) {}
          trackAdminAction('auth_logout', { success: true });
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signInWithOtp = async (email: string) => {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
      });
      return { error };
    } catch (err: any) {
      return { error: err };
    }
  };

  const verifyOtp = async (email: string, token: string) => {
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: 'email'
      });
      return { error };
    } catch (err: any) {
      return { error: err };
    }
  };

  const signOut = async () => {
    try {
      await supabase.rpc('admin_record_auth_audit', {
        p_action: 'LOGOUT',
        p_reason: 'Admin initiated sign out'
      });
    } catch (e) {
      console.warn('Logout audit error:', e);
    }
    try {
      sessionStorage.removeItem('lpu_organizer_active_tab');
      sessionStorage.removeItem('lpu_superadmin_active_tab');
    } catch (e) {}
    setProfile(null);
    setSession(null);
    await supabase.auth.signOut();
  };

  const refreshProfile = async () => {
    if (session?.user) {
      await fetchProfile(session.user.id);
    }
  };

  return (
    <AuthContext.Provider value={{
      session,
      user: session?.user ?? null,
      profile,
      loading,
      signInWithOtp,
      verifyOtp,
      signOut,
      refreshProfile
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// Route guards / Conditional renders

export function RequireAuth({ children, fallback }: { children: React.ReactNode, fallback?: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div>Loading Session...</div>;
  if (!user) return <>{fallback ?? <div>Access Denied — Authenticated session required.</div>}</>;
  return <>{children}</>;
}

export function RequireSuperAdmin({ children, fallback }: { children: React.ReactNode, fallback?: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <div>Loading Permissions...</div>;
  if (!profile?.is_super_admin) {
    return <>{fallback ?? <div style={{ color: 'red', padding: '20px' }}>Access Denied — Super Admin privileges required.</div>}</>;
  }
  return <>{children}</>;
}

export function RequireHeadAdmin({ children, fallback }: { children: React.ReactNode, fallback?: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <div>Loading Permissions...</div>;
  if (!profile?.is_head_admin) {
    return <>{fallback ?? <div style={{ color: 'red', padding: '20px' }}>Access Denied — Head Admin privileges required.</div>}</>;
  }
  return <>{children}</>;
}

export function RequireOrganizer({ children, fallback }: { children: React.ReactNode, fallback?: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <div>Loading Permissions...</div>;
  if (!profile?.org_id) {
    return <>{fallback ?? <div style={{ color: 'red', padding: '20px' }}>Access Denied — Organizer authorization required.</div>}</>;
  }
  return <>{children}</>;
}
