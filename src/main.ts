import './styles.css';
import { PixelCoverApp } from './app';

const root = document.getElementById('app');
if (root) {
  new PixelCoverApp(root);
}
