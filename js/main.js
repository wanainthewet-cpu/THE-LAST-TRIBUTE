window.TLT = window.TLT || {};

window.addEventListener('load', () => {
  const config = {
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#12101a',
    pixelArt: true,
    render: {
      antialias: false,
      roundPixels: true
    },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: '100%',
      height: '100%'
    },
    input: {
      activePointers: 2
    },
    scene: [TLT.GameScene, TLT.UIScene]
  };

  TLT.game = new Phaser.Game(config);

  // Block iOS Safari pinch-zoom and page scrolling
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('gesturechange', e => e.preventDefault());
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
});