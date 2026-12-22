import React from 'react';
import { SystemMapCanvas } from '../../components/SystemMap/SystemMapCanvas';

export const SystemMapPage: React.FC = () => {
  return <SystemMapCanvas initialMode="architecture" isOverlay={false} />;
};

export default SystemMapPage;
