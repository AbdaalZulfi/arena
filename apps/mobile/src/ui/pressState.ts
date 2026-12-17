import type { PressableStateCallbackType } from 'react-native';

/** Pressable's style state with the web's hover (react-native-web adds it; the shared types don't have it). */
export type PressState = PressableStateCallbackType & { hovered?: boolean };
