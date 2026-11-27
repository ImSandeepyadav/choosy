import { useAuth } from '@/providers/AuthProvider';
import { VerifyScreen } from '@/screens/onboarding/VerifyScreen';

export default function RetakeVerification() {
  const { profile } = useAuth();
  return <VerifyScreen role={profile?.role ?? 'girl'} mode="retake" />;
}
