import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { C } from '../../src/ui/kit';

const tab = (name: string, title: string, icon: any) => <Tabs.Screen name={name} options={{ title, tabBarIcon: ({ color, size }) => <Ionicons name={icon} color={color as string} size={size} /> }} />;
export default function TabsLayout() {
  return (
    <Tabs id={undefined} screenOptions={{ headerShown: false, tabBarActiveTintColor: C.pri, tabBarInactiveTintColor: C.mut, tabBarStyle: { height: 64, paddingBottom: 8, paddingTop: 6 }, tabBarLabelStyle: { fontSize: 11.5, fontWeight: '600' } }}>
      {tab('index', 'Home', 'grid-outline')}
      {tab('posts', 'Posts', 'megaphone-outline')}
      {tab('leads', 'Leads', 'funnel-outline')}
      {tab('search', 'Search', 'search-outline')}
      {tab('settings', 'Settings', 'settings-outline')}
    </Tabs>
  );
}
