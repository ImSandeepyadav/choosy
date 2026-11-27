import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUnreadCount } from '@/hooks/use-message-events';
import { tabBarScreenOptions, tabOptions } from '@/navigation/tab-options';

export default function BoyTabsLayout() {
  const insets = useSafeAreaInsets();
  const unread = useUnreadCount();
  return (
    <Tabs screenOptions={tabBarScreenOptions(insets)}>
      <Tabs.Screen name="requests" options={tabOptions('Requests', 'inbox')} />
      <Tabs.Screen name="chats" options={tabOptions('Chats', 'chat', unread)} />
      <Tabs.Screen name="profile" options={tabOptions('Profile', 'user')} />
    </Tabs>
  );
}
