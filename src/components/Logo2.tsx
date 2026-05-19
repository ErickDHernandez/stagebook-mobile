import React from 'react';
import { Image, ImageStyle } from 'react-native';

interface LogoProps {
  width?: number;
  style?: ImageStyle;
  resizeMode?: 'contain' | 'cover' | 'stretch' | 'center'; 
}

export const Logo: React.FC<LogoProps> = ({ width = 100, style, resizeMode }) => {
  return (
    <Image
      source={require('../../assets/images/Logo-Adaptativo.jpg')} 
      style={[{ width: width, height: width * 0.5 }, style]} 
      resizeMode={resizeMode || style?.resizeMode || "contain"} 
    />
  );
};

export default Logo;