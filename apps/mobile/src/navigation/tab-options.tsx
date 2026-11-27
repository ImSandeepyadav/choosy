import type { BottomTabNavigationOptions } from 'expo-router/js-tabs';
import { Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components';
import { colors, fontFamily } from '@/theme';

const BAR_HEIGHT = 60;

/** Shared tab bar look for the girl and boy apps. About 76 tall including the safe area. */
export function tabBarScreenOptions(insets: EdgeInsets): BottomTabNavigationOptions {
  const bottom = Math.max(insets.bottom, 16);
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.textSecondary,
    tabBarStyle: {
      backgroundColor: colors.surface,
      borderTopColor: colors.line,
      borderTopWidth: 1,
      height: BAR_HEIGHT + bottom,
      paddingTop: 8,
      paddingBottom: bottom,
      elevation: 0,
    },
  };
}

export function tabOptions(title: string, icon: IconName, badge?: number): BottomTabNavigationOptions {
  return {
    title,
    tabBarBadge: badge ? (badge > 99 ? '99+' : badge) : undefined,
    tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.ink, fontFamily: fontFamily.body700, fontSize: 11 },
    tabBarAccessibilityLabel: title,
    // Design Nav: a 60×30 purple-tint pill behind the active 20px icon.
    tabBarIcon: ({ color, focused }) => (
      <View
        style={{
          width: 60,
          height: 30,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: focused ? colors.purpleTint : 'transparent',
        }}>
        <Icon name={icon} color={color} size={20} />
      </View>
    ),
    tabBarLabel: ({ focused, color }) => (
      <Text
        style={{
          color,
          fontFamily: focused ? fontFamily.body700 : fontFamily.body500,
          fontSize: 12,
          lineHeight: 16,
        }}>
        {title}
      </Text>
    ),
  };
}
