window.TLT = window.TLT || {};

// Modular appearance options. Colors are drawn by CharacterSprite.
TLT.Appearance = {
  hairstyles: [
    { id: 'short', name: 'Short' },
    { id: 'long', name: 'Long' },
    { id: 'ponytail', name: 'Ponytail' },
    { id: 'braid', name: 'Braid' },
    { id: 'buzz', name: 'Buzz Cut' },
    { id: 'mohawk', name: 'Mohawk' },
    { id: 'bald', name: 'Bald' }
  ],
  hairColors: [
    { id: 'black', name: 'Black', color: 0x1c1612 },
    { id: 'brown', name: 'Brown', color: 0x4a2c17 },
    { id: 'chestnut', name: 'Chestnut', color: 0x6b4423 },
    { id: 'auburn', name: 'Auburn', color: 0x8a3a1c },
    { id: 'red', name: 'Red', color: 0xb5401e },
    { id: 'blonde', name: 'Blonde', color: 0xd8b85a },
    { id: 'grey', name: 'Grey', color: 0x9a9aa0 },
    { id: 'white', name: 'White', color: 0xe8e8e8 }
  ],
  skinTones: [
    { id: 'fair', name: 'Fair', color: 0xf6d5b8 },
    { id: 'light', name: 'Light', color: 0xe8b98f },
    { id: 'tan', name: 'Tan', color: 0xc98f62 },
    { id: 'brown', name: 'Brown', color: 0xa86b43 },
    { id: 'deep', name: 'Deep', color: 0x7a4a2e },
    { id: 'dark', name: 'Dark', color: 0x55321f }
  ],
  faces: [
    { id: 'plain', name: 'Plain' },
    { id: 'brows', name: 'Heavy Brows' },
    { id: 'freckled', name: 'Freckled' },
    { id: 'scarred', name: 'Scarred' }
  ],
  bodyTypes: [
    { id: 'slim', name: 'Slim' },
    { id: 'average', name: 'Average' },
    { id: 'broad', name: 'Broad' }
  ],
  heights: [
    { id: 'short', name: 'Short' },
    { id: 'medium', name: 'Medium' },
    { id: 'tall', name: 'Tall' }
  ],
  clothing: [
    { id: 'tunic', name: 'Brown Tunic', top: 0x8a5e38, bottom: 0x4a3a2a, style: 'basic' },
    { id: 'worker', name: 'Work Shirt', top: 0x5a7a4a, bottom: 0x3a3f4a, style: 'basic' },
    { id: 'overalls', name: 'Overalls', top: 0xc9b98a, bottom: 0x3a5a8a, style: 'overalls' },
    { id: 'coat', name: 'Long Coat', top: 0x5a5f6a, bottom: 0x2a2e36, style: 'long' },
    { id: 'dress', name: 'Dress', top: 0xa84a5a, bottom: 0x8a3a4a, style: 'skirt' },
    { id: 'ragged', name: 'Patched Rags', top: 0x9a8a6a, bottom: 0x5a4a38, style: 'patched' }
  ]
};
