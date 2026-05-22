import { ActivityIndicator, View } from 'react-native';

export default function AuthCallback() {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#121212',
      }}
    >
      <ActivityIndicator size="large" color="#7C3AED" />
    </View>
  );
}