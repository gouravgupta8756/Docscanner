import { PermissionsAndroid, Platform } from 'react-native';

export async function requestScannerPermissions() {
  if (Platform.OS !== 'android') {
    return true;
  }

  const permissions = [PermissionsAndroid.PERMISSIONS.CAMERA];

  if (Platform.Version >= 33) {
    permissions.push(PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES);
  } else {
    permissions.push(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE);
  }

  const result = await PermissionsAndroid.requestMultiple(permissions);
  return permissions.every(permission => {
    const status = result[permission];
    return status === PermissionsAndroid.RESULTS.GRANTED;
  });
}