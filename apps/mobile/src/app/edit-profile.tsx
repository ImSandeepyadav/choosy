import { useAuth } from '@/providers/AuthProvider';
import { ProfileSetupScreen } from '@/screens/onboarding/ProfileSetupScreen';

export default function EditProfile() {
  const { profile } = useAuth();
  return <ProfileSetupScreen role={profile?.role ?? 'girl'} mode="edit" />;
}
