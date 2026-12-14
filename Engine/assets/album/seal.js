// 花笺 · 六瓣珐琅百合。传入同页唯一的 id，便可在一页上使用不同尺寸的花徽。
function flowerSeal(id) {
  const key = 'lily-' + String(id).replace(/[^a-zA-Z0-9_-]/g, '_') + '-';
  const enamel = (name, stops, axis='x1="0" y1="0" x2="0" y2="1"') =>
    `<linearGradient id="${key}${name}" ${axis}>${stops.map(([pct,hex])=>
      `<stop offset="${pct}%" stop-color="#${hex}"/>`).join('')}</linearGradient>`;
  const swatch = name => `url(#${key}${name})`;
  const foil = swatch('gold');
  const dia = 'M0 -20 12 0 0 20 -12 0Z';
  const wheel = (offset,step,markup) => Array.from({length:360/step}, (_,i) =>
    `<g transform="rotate(${offset + step*i})">${markup}</g>`).join('');
  const petals = (angle, shade) => wheel(angle,120,`
    <g data-petal="${angle}" style="transform-origin:center;transform-box:view-box">
      <path d="M0 0C-4-8-19-13-16-30Q-14-39-4-51C-2-54-2-57-2-58C3-51 17-43 16-28C15-14 5-11 0 0Z"
        fill="${swatch(shade)}" stroke="#bc4767" stroke-width=".68"/>
      <path d="M-2-58C3-51 17-43 16-28C15-14 5-11 0 0C3-15-5-19-1-34Q2-46-2-58Z" fill="${swatch('fold')}"/>
      <path d="M-2-58C-3-53-6-49-9-45C-24-25-11-17-5-10C-13-21-16-31-8-42Z" fill="#fffaea" opacity=".83"/>
      <path d="M-2-57Q4-47 2-36Q-1-22 1-14Q-4-25 0-40Q1-46-2-57Z" fill="#fff3dd" opacity=".87"/>
      <path d="M3-16Q13-30 6-43M-4-17Q-10-28-6-39" fill="none" stroke="#ffcfc6" stroke-width=".53"/>
      <path d="M-2-58C3-51 17-43 16-28C15-14 5-11 0 0" fill="none" stroke="${foil}" stroke-width=".78"/>
    </g>`);
  const gleam = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})">
    <path data-luster="" style="transform-box:fill-box;transform-origin:center" d="M0-9Q.8-1 7 0Q.8.6 0 9Q-.8.6-7 0Q-.8-1 0-9Z"
      fill="#fff5cc" stroke="#d39662" stroke-width=".85"/>
    </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="-64 -64 128 128" fill="none">
  <defs>
    ${enamel('gold',[[0,'a95527'],[17,'ffefad'],[27,'fff7e2'],[48,'bf602c'],[59,'ffe78a'],[76,'fffbe4'],[100,'c66834']],'x1="0" y1="0" x2=".78" y2="1"')}
    ${enamel('blush',[[0,'fffbef'],[28,'ffefd9'],[55,'ffa4ae'],[81,'dc3a68'],[100,'8b133d']])}
    ${enamel('rose',[[0,'ffe8dd'],[32,'ffacb1'],[62,'e84c78'],[93,'88173e']])}
    ${enamel('fold',[[0,'fff9e6'],[26,'ffdad3'],[53,'ff87a6'],[87,'af1952']], 'x1=".86" y1=".15" x2=".15" y2=".94"')}
    ${enamel('wine',[[0,'ffb29b'],[24,'dc3c62'],[69,'8a153b'],[100,'520d2d']])}
    ${enamel('ruby',[[0,'ff8e8d'],[30,'f63868'],[66,'ba0639'],[100,'6f0c39']])}
    <clipPath id="${key}cut"><path d="${dia}"/></clipPath>
  </defs>
  <g data-corolla="" stroke-linejoin="round" style="transform-origin:center;transform-box:view-box">
    ${wheel(30,60,`<g data-petal="30" style="transform-origin:center;transform-box:view-box">
      <path d="M0-6Q-17-25 0-45Q17-25 0-6Z" fill="${swatch('wine')}" stroke="${foil}" stroke-width=".95"/>
      <path d="M0-41Q-6-28 0-18Q5-28 0-41Z" fill="#ff929e" opacity=".9"/>
      <path d="M0-15V-32M-4-34L0-45 4-34" stroke="${foil}" stroke-width=".77"/>
      <circle cy="-34" r="1.55" fill="#fff4de" stroke="${foil}" stroke-width=".65"/>
    </g>`)}
    ${petals(60,'rose')}${petals(0,'blush')}
  </g>
  <g data-gem="" style="transform-origin:center;transform-box:view-box">
    ${wheel(0,90,`<path d="M-1-7Q-5-18 0-25Q5-18 1-7Z" fill="${swatch('wine')}" stroke="${foil}" stroke-width="1"/>
      <path d="M0-16V-21" stroke="#ffddb5" stroke-width=".76"/>`)}
    <path d="M0-21Q7-7 17 0Q7 7 0 21Q-7 7-17 0Q-7-7 0-21Z" fill="#7d173d" stroke="${foil}" stroke-width="1.65"/>
    <path d="${dia}" fill="${swatch('ruby')}" stroke="${foil}" stroke-width="2.6"/>
    <path fill="#ffa295" d="M0-17.4 6.8-2 0-9-8 0Z"/>
    <path fill="#fff6dd" d="M0-17.4 0-9-8 0Z"/>
    <path fill="#930034" d="M6.8-2 10.3 0 0 17.4 0 9Z"/>
    <path fill="#ef3f63" d="M0 17.4 0 9-10.3 0Z"/>
    <path fill="#fa7496" d="M-10.3 0-4-1 0 9Z"/>
    <g clip-path="url(#${key}cut)"><path data-flare="" fill="#fff4d9" opacity="0" d="M-12 23 5-23H13L-4 23Z"/></g>
  </g>
  ${gleam(37,-42,.97)}${gleam(-42,39,.76)}${gleam(-5,-8,.57)}
  </svg>`;
}

// WAAPI only. No frame timers, persistent animation styles or idle work.
function bloomSeal(element) {
  const animations = [];
  if (!element) return animations;
  for (const a of element.getAnimations({subtree:true})) {
    if (a.id === 'lily-bloom') a.cancel();
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return animations;
  const play = (target,frames,delay,duration,easing='cubic-bezier(.18,.72,.22,1)') => {
    const a = target.animate(frames,{id:'lily-bloom',duration,delay,easing,fill:'backwards'});
    animations.push(a);
  };
  play(element.querySelector('[data-corolla]'),[
    {transform:'rotate(-43deg) scale(.47)',opacity:0},
    {transform:'rotate(0deg) scale(1)',opacity:1}
  ],0,940);
  for (const p of element.querySelectorAll('[data-petal]')) {
    const layer = Number(p.dataset.petal);
    play(p,[
      {transform:'rotate(-23deg) scale(.18,.6)',opacity:.2},
      {transform:'rotate(2deg) scale(1.025,1.03)',opacity:1,offset:.78},
      {transform:'rotate(0deg) scale(1,1)',opacity:1}
    ],layer===30 ? 0 : layer===60 ? 96 : 180,780);
  }
  play(element.querySelector('[data-gem]'),[
    {transform:'scale(.12)',opacity:0},{transform:'scale(1.1)',opacity:1,offset:.75},
    {transform:'scale(1)',opacity:1}
  ],180,600);
  play(element.querySelector('[data-flare]'),[
    {transform:'translateX(-24px)',opacity:0},{opacity:.72,offset:.5},
    {transform:'translateX(24px)',opacity:0}
  ],645,386,'ease-in-out');
  element.querySelectorAll('[data-luster]').forEach((spark,i)=>play(spark,[
    {transform:'scale(.1) rotate(-40deg)',opacity:0},
    {transform:'scale(1.45) rotate(10deg)',opacity:1,offset:.63},
    {transform:'scale(1) rotate(0deg)',opacity:1}
  ],500+i*100,450,'ease-in-out'));
  return animations;
}
