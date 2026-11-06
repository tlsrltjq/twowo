import { User } from 'firebase/auth';
import { create } from 'zustand';

interface AuthState {
  user: User | null;
  coupleId: string | null;
  loading: boolean;
  deletingAccount: boolean;
  accountDeletionPending: boolean;
  setUser: (user: User | null) => void;
  setCoupleId: (coupleId: string | null) => void;
  setLoading: (loading: boolean) => void;
  setDeletingAccount: (deleting: boolean) => void;
  setAccountDeletionPending: (pending: boolean) => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  user:      null,
  coupleId:  null,
  loading:   true,
  deletingAccount: false,
  accountDeletionPending: false,
  setUser:      (user)     => set({ user }),
  setCoupleId:  (coupleId) => set({ coupleId }),
  setLoading:   (loading)  => set({ loading }),
  setDeletingAccount: (deletingAccount) => set({ deletingAccount }),
  setAccountDeletionPending: (accountDeletionPending) => set({ accountDeletionPending }),
}));
