import AsyncStorage from '@react-native-async-storage/async-storage';

import { createPersistence } from './persistence';

/** The app's own saved data on this device. */
export const appStorage = createPersistence(AsyncStorage);
