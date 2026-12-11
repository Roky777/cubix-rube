const train={
  kind:'train', prompt:'Which row is like the parked train? Match the top colours and keep the bottom still.',
};
const ticket={
  kind:'key', prompt:'The gate needed both marks. Look for a cube piece that matches the two colours of its home.',
};
const bridge={
  kind:'gate', prompt:'Can you move a cube piece the same way? Make room, move the piece, then put the other pieces back.',
};
const seats={
  kind:'swap', prompt:'Trading neighbours put the seats back in order. Find the two cube pieces that need to trade places before you turn them.',
};
const lamp={
  kind:'lamp', prompt:'The lanterns stayed in their spots and turned to face up. See which yellow stickers on the cube need to turn up.',
};
export const smallToys={
  'Turn one layer':train,
  'Make a home for a corner':ticket,
  'The four-turn drop':bridge,
  'Keep white safe':train,
  'Swap two neighbours':seats,
  'Turn yellow up':lamp,
};
