import Phaser from 'phaser';

const config = {
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  parent: 'game-container',
  backgroundColor: '#ffe6f0', 
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 2500 }, // Trọng lực được tăng lên
      debug: false
    }
  },
  scene: {
    preload: preload,
    create: create,
    update: update
  }
};

// Khởi tạo game sẽ được đưa vào phần kịch bản Intro ở cuối file

let player;
let platforms;
let cursors;
let ingredientsCollected = 0;
let isPausedForDialog = false;
let wasTouchingDown = true; // Theo dõi trạng thái chạm đất để làm hiệu ứng đáp

// UI Elements
const dialogOverlay = document.getElementById('dialog-overlay');
const dialogTitle = document.getElementById('dialog-title');
const dialogText = document.getElementById('dialog-text');
const dialogBtn = document.getElementById('dialog-btn');
const itemCountSpan = document.getElementById('item-count');
const victoryOverlay = document.getElementById('victory-overlay');
const restartBtn = document.getElementById('restart-btn');

const ingredientData = {
  flour: { name: 'Bột Mì Mây Trắng 🍚', message: 'Bột mì mịn màng thu thập thành công! Đây chính là sự chân thành – nguyên liệu quan trọng nhất để tạo nên món quà tuyệt vời này.' },
  cream: { name: 'Kem Tươi Ngọt Ngào 🍦', message: 'Lấy được Kem Tươi rồi! Mong cuộc sống tuổi mới của bạn sẽ luôn tràn ngập những điều xốp mềm, ngọt ngào và dễ chịu nhé!' },
  strawberry: { name: 'Dâu Tây Mộng Mơ 🍓', message: 'Đã nhặt được Dâu Tây! Điểm nhấn rực rỡ và xinh xắn nhất trên chiếc bánh – cũng giống như sự đáng yêu luôn tỏa sáng của bạn vậy.' },
  candle: { name: 'Nến Lung Linh 🕯️', message: 'Chiếc nến lung linh đã sẵn sàng! Thắp lên niềm vui, hy vọng và đánh dấu một hành trình mới đầy rực rỡ sắp bắt đầu!' }
};

let endZone;
let cakeSprite;
let currentScene;
let hudText;

function preload() {
  // Nhạc nền đã được chuyển ra thẻ audio HTML bên ngoài
}

function create() {
  currentScene = this;
  ingredientsCollected = 0;
  
  // Ẩn HTML UI cũ, thay bằng Text của Phaser để hiện trực tiếp trong canvas
  document.getElementById('status-ui').style.display = 'none';

  hudText = this.add.text(50, 40, 'Nguyên liệu: 0 / 4', { 
    fontSize: '28px', color: '#ff69b4', fontFamily: 'Nunito', fontWeight: 'bold', stroke: '#fff', strokeThickness: 5 
  });
  hudText.setScrollFactor(0); // Cố định trên camera
  hudText.setDepth(100);

  isPausedForDialog = false;

  // Mở rộng bản đồ và chiều cao để camera có thể theo chiều dọc
  const mapWidth = 7000;
  this.physics.world.setBounds(0, -600, mapWidth, 1200);
  
  // Nền tảng (Platforms) tĩnh
  platforms = this.physics.add.staticGroup();

  const createPlatform = (x, y, count, emoji = '🌸') => {
    let text = '';
    for(let i = 0; i < count; i++) text += emoji;
    let plat = this.add.text(x, y, text, { fontSize: '40px' });
    this.physics.add.existing(plat, true);
    platforms.add(plat);
  };

  // Đám mây kẹo ngọt (Moving Platforms)
  const movingPlatforms = this.physics.add.group();
  
  const createMovingPlatform = (x, y, count, distance, duration) => {
    let text = '';
    for(let i = 0; i < count; i++) text += '☁️';
    let plat = this.add.text(x, y, text, { fontSize: '40px' });
    movingPlatforms.add(plat);
    this.physics.add.existing(plat);
    plat.body.setAllowGravity(false);
    plat.body.setImmovable(true);
    
    // Gắn thêm kẹo 🍬 lên trên mây
    let candy = this.add.text(x + 20, y + 10, '🍬', { fontSize: '20px' });
    
    let speed = distance / (duration / 1000);
    plat.body.setVelocityX(speed);

    this.time.addEvent({
      delay: duration,
      loop: true,
      callback: () => {
        if (plat.body) plat.body.velocity.x *= -1;
      }
    });
    
    // Cập nhật vị trí kẹo đi theo mây
    currentScene.events.on('update', () => {
      if (plat.active) candy.x = plat.x + 20;
    });
  };

  // Chướng ngại vật (Gai xương rồng)
  const obstacles = this.physics.add.staticGroup();
  const createObstacle = (x, y) => {
    let obs = this.add.text(x, y, '🌵', { fontSize: '40px' });
    this.physics.add.existing(obs, true);
    obs.body.setSize(25, 35);
    obs.body.setOffset(10, 5);
    obstacles.add(obs);
  };

  // Nấm nảy
  const mushrooms = this.physics.add.staticGroup();
  const createMushroom = (x, y) => {
    let mush = this.add.text(x, y, '🍄', { fontSize: '40px' });
    this.physics.add.existing(mush, true);
    mush.body.setSize(30, 30);
    mush.body.setOffset(5, 10);
    mushrooms.add(mush);
  };

  // Chỉ dẫn chơi game
  this.add.text(100, 200, 'Dùng mũi tên ⬅️ ➡️ để di chuyển\nNhấn ⬆️ để nhảy thật cao nhé!', { 
    fontSize: '28px', color: '#ff69b4', fontFamily: 'Nunito, sans-serif', fontWeight: 'bold', align: 'center', stroke: '#ffffff', strokeThickness: 4
  });

  this.add.text(900, 150, 'Thu thập đủ 4 nguyên liệu bí mật\nđể làm một chiếc bánh nha! 💖', { 
    fontSize: '28px', color: '#ff69b4', fontFamily: 'Nunito', fontWeight: 'bold', align: 'center', stroke: '#fff', strokeThickness: 4
  });
  
  // Trải hoa ở dưới cùng toàn bộ bản đồ
  for (let i = 0; i < mapWidth; i += 160) {
    createPlatform(i, 560, 4, '🌻'); 
  }

  // --- BỐ TRÍ LẠI CÁC BẬC NHẢY (PLATFORMS) ---
  // Thiết kế cẩn thận, mượt mà và khoảng cách nhảy "dễ thở" hơn

  createObstacle(500, 520); // Gai cản đường 1
  createObstacle(700, 520); // Gai cản đường 2
  
  // 1. Hành trình lấy Bột mì (Nhẹ nhàng làm quen)
  createPlatform(800, 400, 4); 
  createMovingPlatform(1000, 300, 3, 100, 1500); // Mây di chuyển ngắn, dễ canh
  createPlatform(1200, 200, 3); // Bệ đỡ Bột mì

  createObstacle(1400, 520); 

  // 2. Hành trình lấy Kem (Sử dụng Nấm nảy)
  createMushroom(1550, 520); // Nấm bật cao
  createPlatform(1650, 250, 3); // Bệ đón sau khi nảy nấm (cao hẳn lên)
  createPlatform(1900, 300, 2); // Bệ đệm nhỏ (tụt xuống một chút)
  createMovingPlatform(2150, 200, 3, 150, 1800); // Mây đưa lên cao
  createPlatform(2450, 150, 3); // Bệ đỡ Kem

  // 3. Hành trình lấy Dâu tây (Thử thách tránh né)
  createMushroom(2750, 520); 
  createPlatform(2900, 300, 5); // Bệ rất rộng
  createObstacle(3000, 260); // Gai trên bệ (yêu cầu nhảy qua)
  createPlatform(3350, 200, 2); // Bệ đệm
  createMovingPlatform(3550, 250, 3, 200, 2500); // Mây kẹo lướt dài
  createPlatform(3900, 180, 2); // Bệ đệm nhỏ trước dâu
  createPlatform(4150, 100, 3); // Bệ đỡ Dâu tây

  // 4. Hành trình lấy Nến (Vượt mây liên hoàn)
  createMushroom(4450, 520);
  createPlatform(4550, 250, 3);
  createMovingPlatform(4750, 350, 3, 150, 1500); // Mây 1 (thấp)
  createMovingPlatform(5000, 250, 3, 150, 1500); // Mây 2 (cao)
  createPlatform(5250, 150, 3); // Bệ đỡ Nến

  // 5. Đường đến với bánh sinh nhật (Dài thêm một đoạn để tạo cảm xúc)
  // Chỉ để lại thảm hoa hướng dương bên dưới cho người chơi chạy tung tăng về đích

  // Nhóm vật phẩm (Bật trọng lực để chúng rơi và nằm chính xác trên bệ đỡ)
  const items = this.physics.add.group();
  
  const createItem = (x, y, emoji, key) => {
    let item = this.add.text(x, y, emoji, { fontSize: '50px' });
    this.physics.add.existing(item);
    item.body.setBounce(0.3); // Nảy nhẹ một chút khi rớt xuống bệ
    item.itemKey = key;
    items.add(item);
  };

  // Phân bố vật phẩm (đặt thả rơi ngay phía trên bệ đỡ tương ứng)
  createItem(1230, 50, '🍚', 'flour');
  createItem(2480, 0, '🍦', 'cream');
  createItem(4180, -50, '🍓', 'strawberry');
  createItem(5280, 0, '🕯️', 'candle');

  // Player 
  player = this.add.text(100, 450, '🐷', { fontSize: '60px' });
  this.physics.add.existing(player);
  player.body.setBounce(0.1);
  player.body.setCollideWorldBounds(true);
  player.body.setSize(45, 45);
  player.body.setOffset(10, 15);

  // Cách tạo hiệu ứng bụi bằng chữ khi chạy

  this.time.addEvent({
    delay: 100,
    loop: true,
    callback: () => {
      if (player.body.velocity.x !== 0 && player.body.touching.down) {
        let dust = this.add.text(player.x + 30, player.y + 40, '💨', { fontSize: '15px' });
        this.tweens.add({
          targets: dust,
          y: dust.y - 20,
          alpha: 0,
          duration: 500,
          onComplete: () => dust.destroy()
        });
      }
    }
  });

  // Camera
  this.cameras.main.setBounds(0, -600, mapWidth, 1200);
  this.cameras.main.startFollow(player, true, 0.08, 0.08); 
  this.cameras.main.setZoom(1.1); // Zoom nhẹ hơn chút để nhìn được bao quát hơn

  // Vùng đích đến ở tận cuối map
  endZone = this.add.zone(mapWidth - 300, 300).setSize(200, 600);
  this.physics.world.enable(endZone);
  endZone.body.setAllowGravity(false);
  
  // Bánh sinh nhật (Hạ xuống mặt đất hoa hướng dương)
  cakeSprite = this.add.text(mapWidth - 300, 430, '🎂', { fontSize: '120px' });
  this.physics.add.existing(cakeSprite, true);
  cakeSprite.setVisible(false);

  // Va chạm
  this.physics.add.collider(player, platforms);
  this.physics.add.collider(player, obstacles, hitObstacle, null, this);
  this.physics.add.collider(player, mushrooms, hitMushroom, null, this);
  
  // Để vật phẩm rơi và đậu trên nền tảng
  this.physics.add.collider(items, platforms);

  // Xử lý khi đứng trên mây kẹo
  this.physics.add.collider(player, movingPlatforms, (playerObj, plat) => {
    if (plat.body.touching.up && playerObj.body.touching.down) {
      if (!cursors.left.isDown && !cursors.right.isDown) {
        playerObj.x += plat.body.velocity.x * (1/60); // Trôi theo mây
      }
    }
  });

  this.physics.add.overlap(player, items, collectItem, null, this);
  this.physics.add.overlap(player, endZone, reachEnd, null, this);

  cursors = this.input.keyboard.createCursorKeys();
  
  dialogBtn.onclick = () => {
    dialogOverlay.classList.add('hidden');
    isPausedForDialog = false;
    currentScene.physics.resume();
    
    // Nếu vừa đóng hộp thoại thứ 4 thì hiện chỉ dẫn to giữa màn hình
    if (ingredientsCollected === 4 && !currentScene.bigTextShown) {
      currentScene.bigTextShown = true;
      let bigText = currentScene.add.text(
        currentScene.cameras.main.worldView.centerX, 
        currentScene.cameras.main.worldView.centerY - 100, 
        '🎉 ĐÃ ĐỦ NGUYÊN LIỆU!\nHÃY CHẠY ĐẾN CUỐI ĐƯỜNG ĐỂ LÀM BÁNH! 🎂➡️', 
        { 
          fontSize: '36px', 
          color: '#ffffff', 
          fontFamily: 'Nunito', 
          fontWeight: '900', 
          align: 'center', 
          stroke: '#ff1493', 
          strokeThickness: 8,
          shadow: { offsetX: 3, offsetY: 3, color: '#000', blur: 10, stroke: true, fill: true }
        }
      );
      bigText.setOrigin(0.5);
      bigText.setScrollFactor(0); // Cố định trên màn hình (UI layer)
      bigText.setDepth(100);

      currentScene.tweens.add({
        targets: bigText,
        scale: 1.1,
        duration: 500,
        yoyo: true,
        repeat: -1
      });
    }
  };
}

function update() {
  if (isPausedForDialog) {
    player.body.setVelocityX(0);
    return;
  }

  // Tốc độ lợn chạy nhanh hơn chút
  const speed = 400; 
  // Sức bật nhảy thấp lại theo yêu cầu
  const jumpForce = -950;

  if (cursors.left.isDown) {
    player.body.setVelocityX(-speed);
    player.flipX = true; 
  } else if (cursors.right.isDown) {
    player.body.setVelocityX(speed);
    player.flipX = false; 
  } else {
    // Ma sát trượt nhẹ
    player.body.setVelocityX(player.body.velocity.x * 0.8);
  }

  const isTouchingDown = player.body.touching.down || player.body.blocked.down;

  // Hiệu ứng tiếp đất (Landing effect)
  if (!wasTouchingDown && isTouchingDown) {
    createDustEffect(currentScene, player.x + 20, player.y + 45, 5);
  }

  // Dùng JustDown để bắt buộc người chơi phải nhấn phím lại cho mỗi lần nhảy, 
  // ngăn chặn việc giữ phím nhảy liên tục hoặc dậm nhảy nhiều lần trong không trung.
  if (Phaser.Input.Keyboard.JustDown(cursors.up) && isTouchingDown) {
    player.body.setVelocityY(jumpForce);
    // Hiệu ứng dậm nhảy (Jump effect)
    createDustEffect(currentScene, player.x + 20, player.y + 45, 3);
  }

  // Rơi xuống vực - reset về check point đầu
  if (player.y > 1000) {
    player.setPosition(100, 400);
    player.body.setVelocity(0, 0);
  }

  wasTouchingDown = isTouchingDown;
}

// ==========================================
// KỊCH BẢN INTRO (MỞ ĐẦU)
// ==========================================
const introOverlay = document.getElementById('intro-overlay');
if (introOverlay) {
  const scenes = [
    document.getElementById('intro-scene-0'),
    document.getElementById('intro-scene-1'),
    document.getElementById('intro-scene-2'),
    document.getElementById('intro-scene-3'),
    document.getElementById('intro-scene-4')
  ];
  
  let currentScene = 0;
  let introStarted = false;
  
  const nextScene = () => {
    if (currentScene >= scenes.length - 1) return;
    
    scenes[currentScene].classList.remove('active');
    currentScene++;
    
    // Đổi màu nền dịu dàng cho từng cảnh
    if (currentScene === 2) introOverlay.style.backgroundColor = '#2c221a'; 
    else if (currentScene === 3) introOverlay.style.backgroundColor = '#1a1a24'; 
    else if (currentScene === 4) introOverlay.style.backgroundColor = '#2d1b2e'; 

    scenes[currentScene].classList.add('active');
  };

  // Nút Phát Đoạn Mở Đầu (Scene 0)
  document.getElementById('pre-start-btn').onclick = () => {
    if (introStarted) return;
    introStarted = true;
    
    // Bật nhạc nền dịu dàng ngay lập tức
    const bgm = document.getElementById('bgm-audio');
    if (bgm) {
      bgm.volume = 0.5;
      bgm.play().catch(e => console.log('Lỗi phát nhạc:', e));
    }

    nextScene(); // Bật scene 1

    // Bắt đầu chuỗi thời gian chuyển cảnh từ từ (mỗi cảnh ~5s)
    setTimeout(nextScene, 5000); // 1 -> 2
    setTimeout(nextScene, 10000); // 2 -> 3
    setTimeout(nextScene, 15000); // 3 -> 4
  };

  // Nút Bắt đầu thôi (Scene 4)
  document.getElementById('start-game-btn').onclick = () => {
    introOverlay.style.opacity = '0'; // Fade out
    setTimeout(() => {
      introOverlay.style.display = 'none';
      new Phaser.Game(config); // Bắt đầu game thực sự
    }, 1000);
  };
} else {
  // Fallback nếu không có intro
  new Phaser.Game(config);
}

// Hàm phụ tạo khói bụi tung mù mịt
function createDustEffect(scene, x, y, amount) {
  for (let i = 0; i < amount; i++) {
    let dust = scene.add.text(x, y, '💨', { fontSize: '18px' });
    scene.physics.add.existing(dust);
    dust.body.setVelocity(Phaser.Math.Between(-100, 100), Phaser.Math.Between(-50, 0));
    dust.body.setAllowGravity(false);
    scene.tweens.add({
      targets: dust,
      alpha: 0,
      scale: 1.5,
      duration: 600,
      onComplete: () => dust.destroy()
    });
  }
}

function collectItem(playerObject, item) {
  if (item.isCollected) return;
  item.isCollected = true;
  
  // Tắt va chạm để không nhặt 2 lần
  item.body.enable = false; 

  // Dừng di chuyển của người chơi nhưng không dừng physics
  isPausedForDialog = true;
  playerObject.body.setVelocity(0, 0);

  // 1. Hiệu ứng vật phẩm bay lên và xoay
  currentScene.tweens.add({
    targets: item,
    y: item.y - 120,
    rotation: Math.PI * 4,
    scale: 2,
    duration: 1000,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      // 2. Nổ tim tung tóe đẹp hơn (Star burst effect)
      for(let i = 0; i < 20; i++) {
        let heart = currentScene.add.text(item.x, item.y, '💖', { fontSize: '30px' });
        currentScene.physics.add.existing(heart);
        
        let angle = (i / 20) * Math.PI * 2;
        let speed = Phaser.Math.Between(150, 350);
        heart.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed - 150);
        
        currentScene.tweens.add({ 
          targets: heart, 
          alpha: 0, 
          scale: 0.5,
          rotation: Math.PI,
          duration: 1500, 
          ease: 'Power2',
          onComplete: () => heart.destroy() 
        });
      }

      item.destroy(); 
      
      ingredientsCollected += 1;
      if (ingredientsCollected < 4) {
        hudText.setText(`Nguyên liệu: ${ingredientsCollected} / 4`);
      } else {
        hudText.setText('Nguyên liệu: 4 / 4\n🎉 ĐÃ ĐỦ! Hãy chạy thẳng sang phải! ➡️🎂');
        hudText.setColor('#ff1493');
      }

      const data = ingredientData[item.itemKey];
      
      dialogTitle.innerText = data.name;
      dialogText.innerText = data.message;
      
      // 3. Hiện hộp thoại và Dừng toàn bộ game
      dialogOverlay.classList.remove('hidden');
      currentScene.physics.pause();
    }
  });
}

function reachEnd(playerObject, zone) {
  if (ingredientsCollected >= 4 && !cakeSprite.visible) {
    cakeSprite.setVisible(true);
    
    // Hiệu ứng cái bánh nảy lên cực mạnh, phóng to và rung màn hình
    cakeSprite.y = 100;
    cakeSprite.setScale(0.1); 
    cakeSprite.setOrigin(0.5, 0.5); 
    cakeSprite.x += 60; // Dời tâm để bánh ở đúng vị trí
    
    currentScene.cameras.main.flash(800, 255, 255, 255); // Chớp sáng trắng
    currentScene.cameras.main.shake(1000, 0.03); // Rung màn hình

    currentScene.tweens.add({
      targets: cakeSprite,
      y: 430,
      scale: 1.5, // Phóng to khổng lồ
      rotation: Math.PI * 2, // Xoay 1 vòng
      ease: 'Bounce.easeOut',
      duration: 2000
    });

    isPausedForDialog = true;
    player.body.setVelocityX(0);
    currentScene.physics.pause();

    // Vụ nổ pháo hoa khổng lồ tỏa ra từ tâm bánh sinh nhật
    createFireworks(currentScene, cakeSprite.x, 430, 80); 

    // Pháo hoa nổ liên tục ngẫu nhiên trên toàn bộ màn hình camera
    let fireworkTimer = setInterval(() => {
      // Bắn ngẫu nhiên trong khoảng xung quanh người chơi
      let randX = player.x + Phaser.Math.Between(-500, 500);
      let randY = player.y + Phaser.Math.Between(-400, 100);
      createFireworks(currentScene, randX, randY, 20); // Ít hạt hơn để không lag
    }, 300);

    setTimeout(() => {
      victoryOverlay.classList.remove('hidden');
      clearInterval(fireworkTimer); // Dừng pháo hoa khi hiện bảng
    }, 6000); // Tăng thời gian ăn mừng lên 6 giây
  }
}

function hitObstacle(playerObject, obstacle) {
  // Hất văng người chơi ra khỏi gai
  let dir = playerObject.x < obstacle.x ? -400 : 400;
  playerObject.body.setVelocity(dir, -500);
  playerObject.alpha = 0.5;
  setTimeout(() => { playerObject.alpha = 1; }, 300);
  createDustEffect(currentScene, playerObject.x + 20, playerObject.y + 30, 5);
}

function hitMushroom(playerObject, mushroom) {
  // Nảy cao nếu rơi trúng nấm từ trên xuống
  if (playerObject.body.touching.down && mushroom.body.touching.up) {
    playerObject.body.setVelocityY(-1400); // Lực nảy vừa phải
    createDustEffect(currentScene, mushroom.x + 20, mushroom.y, 10);
    
    // Hiệu ứng nấm bẹp xuống rồi phồng lên
    currentScene.tweens.add({
      targets: mushroom,
      scaleY: 0.5,
      y: mushroom.y + 10,
      duration: 100,
      yoyo: true,
      ease: 'Quad.easeOut'
    });
  }
}

function createFireworks(scene, x, y, particleCount = 30) {
  const emojis = ['✨', '💖', '🎉', '🌟', '🎊', '🎈'];
  
  // Bắn pháo hoa thành vòng tròn nổ (Burst)
  for (let i = 0; i < particleCount; i++) {
    let particle = scene.add.text(x, y, emojis[Math.floor(Math.random() * emojis.length)], { fontSize: '40px' });
    scene.physics.add.existing(particle);
    
    let angle = (i / particleCount) * Math.PI * 2;
    let speed = Phaser.Math.Between(200, 800);
    
    particle.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    particle.body.setGravityY(400); // Rơi xuống nhanh dần
    
    scene.tweens.add({
      targets: particle,
      alpha: 0,
      scale: 0.2,
      rotation: Phaser.Math.Between(-Math.PI, Math.PI),
      duration: 2500,
      ease: 'Cubic.easeOut',
      onComplete: () => particle.destroy()
    });
  }
}
