import './ui/style.css';
import { startApp } from './ui/app';
import { installSoundToggle } from './ui/sfx';

installSoundToggle();
startApp(document.querySelector<HTMLDivElement>('#app')!);
