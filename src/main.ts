import { startApp } from './ui/app';
import './ui/style.css';

const root = document.getElementById('app');
if (!root) throw new Error('找不到 #app');
startApp(root);
