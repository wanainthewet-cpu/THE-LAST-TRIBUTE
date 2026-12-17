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
    // MenuScene is first, so it starts automatically.
    // Draw order: GameScene (world) < EnvFxScene (light/weather) < UIScene (HUD)
    scene: [
      TLT.MenuScene,
      TLT.CreatorScene,
      TLT.SummaryScene,
      TLT.GameScene,
      TLT.EnvFxScene,
      TLT.UIScene
    ]
  };

  TLT.game = new Phaser.Game(config);

  // "< MENU" button: leave the test arena and go back to the registry
  const back = document.getElementById('backBtn');
  if (back) {
    back.addEventListener('click', () => {
      back.style.display = 'none';
      const sm = TLT.game.scene;
      sm.stop('UIScene');
      sm.stop('EnvFxScene');
      sm.stop('GameScene');
      sm.start('MenuScene');
    });
  }

  // Block iOS Safari pinch-zoom and page scrolling (but not in the text box)
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('gesturechange', e => e.preventDefault());
  document.addEventListener('touchmove', e => {
    if (e.target && e.target.closest && e.target.closest('#prompt')) return;
    e.preventDefault();
  }, { passive: false });
});