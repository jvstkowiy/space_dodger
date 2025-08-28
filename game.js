(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  let width = canvas.width, height = canvas.height;
  const startBtn = document.getElementById('startBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const restartBtn = document.getElementById('restartBtn');
  const muteBtn = document.getElementById('muteBtn');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const livesEl = document.getElementById('lives');
  const gameOverPanel = document.getElementById('gameOverPanel');
  const finalScore = document.getElementById('finalScore');

  // Game state
  let running = false;
  let paused = false;
  let muted = false;
  let lastTime = 0;
  let spawnTimer = 0;
  let spawnInterval = 900; // ms
  let asteroids = [];
  let player;
  let score = 0;
  let best = parseInt(localStorage.getItem('space_dodger_best') || '0', 10);
  let lives = 3;
  bestEl.textContent = best;

  // Simple sounds (using WebAudio)
  const audioCtx = window.AudioContext ? new AudioContext() : null;
  function beep(freq=440, time=0.05, type='sine') {
    if(muted || !audioCtx) return;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.value = 0.06;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + time);
    setTimeout(()=>o.stop(), time*1000 + 20);
  }

  function resizeCanvas() {
    // keep internal resolution fixed; CSS resizes for responsiveness
    const rect = canvas.getBoundingClientRect();
    width = canvas.width;
    height = canvas.height;
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Player factory
  function createPlayer() {
    return {
      x: width/2,
      y: height - 34,
      w: 36,
      h: 12,
      speed: 320,
      color: '#7cf'
    };
  }

  function resetGame() {
    asteroids = [];
    spawnTimer = 0;
    score = 0;
    lives = 3;
    player = createPlayer();
    running = true;
    paused = false;
    gameOverPanel.style.display = 'none';
    scoreEl.textContent = score;
    livesEl.textContent = lives;
  }

  function endGame() {
    running = false;
    gameOverPanel.style.display = 'block';
    finalScore.textContent = 'You scored ' + score + ' points';
    if(score > best) {
      best = score;
      localStorage.setItem('space_dodger_best', String(best));
      bestEl.textContent = best;
    }
    beep(180,0.2,'sawtooth');
  }

  // Asteroid factory
  function spawnAsteroid() {
    const size = Math.random()*28 + 8;
    const x = Math.random()*(width - size) + size/2;
    const speed = Math.random()*120 + 60 + Math.min(score/5, 200);
    asteroids.push({x, y:-size, r:size/2, speed, spin:Math.random()*0.04-0.02, ang:Math.random()*Math.PI*2});
  }

  function update(dt) {
    if(!running || paused) return;
    spawnTimer += dt*1000;
    if(spawnTimer > spawnInterval) {
      spawnTimer = 0;
      spawnAsteroid();
      // gradually reduce spawn interval to increase difficulty
      spawnInterval = Math.max(300, spawnInterval - 8);
    }

    // player movement (from keys)
    if(keys.left) player.x -= player.speed * dt;
    if(keys.right) player.x += player.speed * dt;
    // clamp
    player.x = Math.max(player.w/2, Math.min(width - player.w/2, player.x));

    // update asteroids
    for(let i=asteroids.length-1;i>=0;i--) {
      const a = asteroids[i];
      a.y += a.speed * dt;
      a.ang += a.spin;
      if(a.y - a.r > height + 20) {
        // escaped -> score
        asteroids.splice(i,1);
        score += 10;
        scoreEl.textContent = score;
        beep(880,0.02,'sine');
      }
    }

    // collision check: approximate player as rectangle, asteroids as circles
    for(let i=asteroids.length-1;i>=0;i--) {
      const a = asteroids[i];
      // nearest point on rect to circle center
      const rx = Math.max(player.x - player.w/2, Math.min(a.x, player.x + player.w/2));
      const ry = Math.max(player.y - player.h/2, Math.min(a.y, player.y + player.h/2));
      const dx = a.x - rx, dy = a.y - ry;
      if(dx*dx + dy*dy < a.r*a.r) {
        // collision
        asteroids.splice(i,1);
        lives -= 1;
        livesEl.textContent = lives;
        beep(120,0.15,'triangle');
        if(lives <= 0) {
          endGame();
        }
      }
    }
  }

  function drawStarfield() {
    // subtle starfield
    ctx.fillStyle = '#041223';
    ctx.fillRect(0,0,width,height);
    // draw random stars (consistent seed per frame not necessary)
    for(let i=0;i<60;i++) {
      const x = (i*37) % width;
      const y = (i*71) % height;
      const s = (i%6)/6 + 0.4;
      ctx.fillStyle = 'rgba(180,220,255,' + (s*0.12) + ')';
      ctx.fillRect(x + (i%3), y + (i%5), s, s);
    }
  }

  function draw() {
    // clear
    drawStarfield();

    // draw player as triangle ship
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.beginPath();
    ctx.moveTo(0,-14);
    ctx.lineTo(12,10);
    ctx.lineTo(-12,10);
    ctx.closePath();
    ctx.fillStyle = 'rgba(140,220,255,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // engine glow
    ctx.beginPath(); ctx.ellipse(0,16,6,3,0,0,Math.PI*2);
    ctx.fillStyle = 'rgba(124,200,255,0.06)'; ctx.fill();
    ctx.restore();

    // draw asteroids
    for(const a of asteroids) {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.ang);
      // rock body
      ctx.beginPath();
      const spikes = 8;
      for(let i=0;i<spikes;i++) {
        const ang = (i/spikes) * Math.PI*2;
        const rad = a.r * (0.78 + Math.random()*0.45);
        const sx = Math.cos(ang) * rad;
        const sy = Math.sin(ang) * rad;
        if(i===0) ctx.moveTo(sx,sy); else ctx.lineTo(sx,sy);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(-a.r,-a.r,a.r,a.r);
      g.addColorStop(0,'#6b6b6b'); g.addColorStop(1,'#2a2a2a');
      ctx.fillStyle = g;
      ctx.fill();
      // crater
      ctx.beginPath(); ctx.arc(-a.r*0.2, -a.r*0.1, Math.max(2, a.r*0.28), 0, Math.PI*2);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fill();
      ctx.restore();
    }

    // HUD overlay
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(8,8,160,28);
    ctx.fillStyle = '#dff'; ctx.font = '600 14px system-ui,Segoe UI,Roboto,Arial'; ctx.fillText('Score: ' + score, 14, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(width-140,8,132,28);
    ctx.fillStyle = '#dff'; ctx.fillText('Lives: ' + lives, width-134, 28);
  }

  // Game loop
  function loop(ts) {
    if(!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    draw();
    if(running) requestAnimationFrame(loop);
  }

  // Input
  const keys = {left:false,right:false};
  window.addEventListener('keydown', e => {
    if(e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if(e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if(e.code === 'Space') {
      if(!running) { resetGame(); requestAnimationFrame(loop); }
      else { paused = !paused; if(!paused) { lastTime=0; requestAnimationFrame(loop); } }
    }
    if(e.key === 'p' || e.key === 'P') { paused = !paused; if(!paused) { lastTime=0; requestAnimationFrame(loop); } }
  });
  window.addEventListener('keyup', e => {
    if(e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if(e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });

  // Touch controls (simple)
  let touchStartX = null;
  canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0]; touchStartX = t.clientX;
  }, {passive:false});
  canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = e.touches[0];
    if(touchStartX !== null) {
      const dx = t.clientX - touchStartX;
      // move player proportionally
      player.x += dx * 0.5;
      touchStartX = t.clientX;
      player.x = Math.max(player.w/2, Math.min(width - player.w/2, player.x));
    }
  }, {passive:false});
  canvas.addEventListener('touchend', e => { touchStartX = null; });

  // Buttons
  startBtn.addEventListener('click', ()=>{
    if(!running) { resetGame(); requestAnimationFrame(loop); }
    else { paused = false; lastTime = 0; requestAnimationFrame(loop); }
  });
  pauseBtn.addEventListener('click', ()=>{ paused = !paused; if(!paused) { lastTime=0; requestAnimationFrame(loop); } });
  restartBtn && restartBtn.addEventListener('click', ()=>{ resetGame(); requestAnimationFrame(loop); });
  muteBtn.addEventListener('click', ()=>{ muted = !muted; muteBtn.textContent = muted ? 'Unmute' : 'Mute'; });

  // focus canvas for keyboard
  canvas.addEventListener('click', ()=> canvas.focus());
  canvas.focus();

  // initial draw
  player = createPlayer();
  draw();

  // accessibility: allow start with Enter when focused on canvas
  canvas.addEventListener('keydown', e => { if(e.key === 'Enter') { startBtn.click(); } });

  // show best
  bestEl.textContent = best;

  // initial instructions overlay handled by sidebar
})();