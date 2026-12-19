import { Capacitor } from '@capacitor/core';
import { SavePassword } from '@capgo/capacitor-autofill-save-password';

export const isNativeAutofillSupported = () => Capacitor.isNativePlatform();

export async function promptSaveCredentials(username, password) {
  if (!isNativeAutofillSupported() || !username || !password) return;
  try {
    await SavePassword.promptDialog({
      username: username.trim(),
      password,
      url: 'tapbring.com',
      title: 'Tapbring'
    });
  } catch {
    // User dismissed prompt or OS declined — never block login
  }
}

export async function readSavedCredentials() {
  if (!isNativeAutofillSupported()) return null;
  try {
    const result = await SavePassword.readPassword();
    if (result?.username && result?.password) {
      return { username: result.username, password: result.password };
    }
    return null;
  } catch {
    return null;
  }
}