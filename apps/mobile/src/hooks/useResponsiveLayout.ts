import { useWindowDimensions, type ViewStyle } from 'react-native';

export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isTablet = width >= 720;

  const contentContainer: ViewStyle = isTablet
    ? { width: '100%', maxWidth: 860, alignSelf: 'center' }
    : { width: '100%' };

  const formContainer: ViewStyle = isTablet
    ? { width: '100%', maxWidth: 480, alignSelf: 'center' }
    : { width: '100%' };

  const modalContainer: ViewStyle = isTablet
    ? { width: '100%', maxWidth: 480, alignSelf: 'center' }
    : { width: '100%' };

  return {
    width,
    height,
    isLandscape,
    isTablet,
    contentContainer,
    formContainer,
    modalContainer,
  };
}
