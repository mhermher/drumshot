import './style.css';
import { BeatSurvivorGame } from './game';

declare global {
  interface Window {
    __beatGame?: BeatSurvivorGame;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__beatGame = new BeatSurvivorGame();
});
