window.TLT = window.TLT || {};

(function () {
  const I = TLT.Items;
  const extra = {};

  function def(o) {
    return {
      id: o.id, name: o.name, desc: o.desc, category: o.category || 'medical', icon: o.icon || o.id,
      weight: o.weight, maxStack: o.maxStack || 1, consumable: false, usable: false, use: null, useNote: '',
      droppable: true, collectible: true, props: o.props || {}
    };
  }
  function reg(o) {
    const d = def(o);
    extra[d.id] = d;
    I.list.push(d);
    I.ids.push(d.id);
  }

  reg({ id: 'antiseptic', name: 'Antiseptic', weight: 0.15, maxStack: 10, props: { med: 'clean' },
    desc: 'A small bottle of herbal antiseptic wash. Cleans a wound and lowers infection. One use per treatment.' });
  reg({ id: 'splint', name: 'Splint', weight: 0.4, maxStack: 5, props: { med: 'splint' },
    desc: 'Sticks bound with plant fibre. Holds a broken or twisted limb still.' });
  reg({ id: 'herbal_poultice', name: 'Herbal Poultice', weight: 0.1, maxStack: 10, props: { med: 'poultice' },
    desc: 'Crushed herbs packed in leaves. Eases pain, fights infection and speeds healing for a while.' });
  reg({ id: 'first_aid_kit', name: 'Basic First Aid Kit', weight: 0.8, maxStack: 1,
    props: { med: 'kit', maxDurability: 5 },
    desc: 'A tidy kit that cleans and dresses a wound in one go. Each use takes one charge (shown as durability).' });

  const og = I.get;
  const oh = I.has;
  const od = I.describe;
  I.get = function (id) { return extra[id] || og(id); };
  I.has = function (id) { return !!extra[id] || oh(id); };
  I.describe = function (d) {
    const out = od.call(I, d);
    const m = d.props && d.props.med;
    if (m) {
      const t = TLT.MedConfig.TREAT[m];
      out.push('Medical: used from the HEALTH screen (' + (t ? t.name : m) + ')');
    }
    return out;
  };

  // existing items now point to the medical screen instead of "not available yet"
  const b = I.get('bandage');
  if (b) { b.useNote = 'Bandage: tap the HEALTH box (top right) to treat an injury.'; b.props.med = 'bandage'; }
  const h = I.get('medicinal_herb');
  if (h) h.useNote = 'Medicinal Herb: craft a Herbal Poultice or Antiseptic (CRAFT).';

  // ---------- recipes (added before the crafting system builds its actions) ----------
  const R = TLT.Recipes;
  const rx = {};
  function rec(o) {
    const r = { id: o.id, name: o.name, desc: o.desc, category: 'Medical', result: o.result, mats: o.mats,
      durationMin: o.durationMin, skill: o.skill || null, minSkill: 0, tool: null, station: null, unlock: null, quality: null };
    rx[r.id] = r;
    R.list.push(r);
  }
  const rg = R.get;
  R.get = function (id) { return rx[id] || rg(id); };

  rec({ id: 'antiseptic', name: 'Antiseptic', desc: 'Boil herbs into a wash. Uses up a Water Bottle.',
    result: { defId: 'antiseptic', qty: 2 },
    mats: [{ defId: 'medicinal_herb', qty: 3 }, { defId: 'wild_plant', qty: 2 }, { defId: 'water_bottle', qty: 1 }],
    durationMin: 25, skill: 'herbalism' });
  rec({ id: 'splint', name: 'Splint', desc: 'Bind sticks together to hold a limb still.',
    result: { defId: 'splint', qty: 1 }, mats: [{ defId: 'stick', qty: 3 }, { defId: 'wild_plant', qty: 2 }],
    durationMin: 15, skill: 'crafting' });
  rec({ id: 'poultice', name: 'Herbal Poultice', desc: 'Pack crushed herbs in leaves.',
    result: { defId: 'herbal_poultice', qty: 1 }, mats: [{ defId: 'medicinal_herb', qty: 2 }, { defId: 'wild_plant', qty: 1 }],
    durationMin: 15, skill: 'herbalism' });
  rec({ id: 'first_aid_kit', name: 'First Aid Kit', desc: 'Pack bandages, antiseptic and cloth into a kit with five charges.',
    result: { defId: 'first_aid_kit', qty: 1 },
    mats: [{ defId: 'bandage', qty: 3 }, { defId: 'antiseptic', qty: 1 }, { defId: 'fabric_scraps', qty: 2 }],
    durationMin: 30, skill: 'firstaid' });
})();