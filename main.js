//--------------------------------------------------
// Canvas & 基本設定
//--------------------------------------------------
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

const INFO_WIDTH = 300; // 左側資訊欄
const GAME_WIDTH = () => WIDTH() - INFO_WIDTH; // 動態跑道寬度
const WIDTH = () => canvas.width;
const HEIGHT = () => canvas.height;

let tilt_threshold = 0.02;
let tilt_cooldown = 15;
let MAX_HEARTS = 5;
let GAME_TIME = 60;
let INVINCIBLE_TIME = 1.5;

// Player
let player_w = 100, player_h = 140;
let PLAYER_Y = 0;
let player_lane = 1;
let hearts = MAX_HEARTS;

// Game
let obstacles = [];
let obstacle_w = 60, obstacle_h = 60;
let obstacle_speed = 5;
let spawn_timer = 0;
let score = 0;
let game_started = false;
let game_over = false;
let start_time = 0;
let tilt_cool = 0;
let invincible = false;
let invincible_start = 0;
let detected = false;
let tilt = 0;

//--------------------------------------------------
// Load Images
//--------------------------------------------------
const penguin = new Image(); penguin.src = "assets/penguin.png";
const iceberg = new Image(); iceberg.src = "assets/iceberg.png";
const ice_track = new Image(); ice_track.src = "assets/ice_track.png";
const main_bg = new Image(); main_bg.src = "assets/main_bg.png";
const star = new Image(); star.src = "assets/star_icon.png";

let imagesLoaded = 0;
const images = [penguin, iceberg, ice_track, main_bg, star];
images.forEach(img => {
    img.onload = () => {
        imagesLoaded++;
        if (imagesLoaded === images.length) requestAnimationFrame(loop);
    };
});

//--------------------------------------------------
// Mediapipe Camera & Pose
//--------------------------------------------------
const video = document.getElementById("video");
const pose = new Pose({ locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${f}` });
pose.setOptions({ modelComplexity:0, minDetectionConfidence:0.5, minTrackingConfidence:0.5 });

pose.onResults(res => {
    detected = false;
    if (!res.poseLandmarks) return;

    detected = true;
    const lm = res.poseLandmarks;
    const left = lm[11];
    const right = lm[12];
    tilt = left.y - right.y;

    if (tilt_cool === 0) {
        if (tilt > tilt_threshold && player_lane > 0) {
            player_lane--;
            tilt_cool = tilt_cooldown;
        }
        else if (tilt < -tilt_threshold && player_lane < 2) {
            player_lane++;
            tilt_cool = tilt_cooldown;
        }
    }
});

async function startCameraLoop() {
    await video.play();
    async function processFrame() {
        await pose.send({ image: video });
        requestAnimationFrame(processFrame);
    }
    requestAnimationFrame(processFrame);
}

navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
    video.srcObject = stream;
    video.onloadeddata = () => startCameraLoop();
});

//--------------------------------------------------
// Lane 計算
//--------------------------------------------------
function get_lane_x(lane, y){
    let H = HEIGHT();
    let w = GAME_WIDTH();
    let ts = INFO_WIDTH + w * 0.35;
    let te = INFO_WIDTH + w * 0.65;
    let bs = INFO_WIDTH + w * 0.05;
    let be = INFO_WIDTH + w * 0.95;

    let r = y / H;
    let s = ts + (bs - ts) * r;
    let e = te + (be - te) * r;

    return s + (e - s) / 3 * (lane + 0.5);
}

//--------------------------------------------------
// Reset Game
//--------------------------------------------------
function reset_game(){
    resizeCanvas(); // 保證 canvas 尺寸正確
    player_lane = 1;
    hearts = MAX_HEARTS;
    obstacles = [];
    score = 0;
    tilt_cool = 0;
    invincible = false;
    invincible_start = 0;
    game_over = false;
    start_time = performance.now()/1000;
    PLAYER_Y = HEIGHT() * 0.15;
}

//--------------------------------------------------
// Keyboard 控制
//--------------------------------------------------
window.addEventListener("keydown", e => {
    const key = e.key.toLowerCase();
    if (key === "s" && !game_started) { game_started = true; reset_game(); }
    if (key === "q" && game_started && !game_over) game_over = true;
    if (key === "r") { game_started = false; } // 回到主頁面
});

//--------------------------------------------------
// 滑鼠點擊開始遊戲
//--------------------------------------------------
canvas.addEventListener("click", () => {
    if (!game_started) { game_started = true; reset_game(); }
});

//--------------------------------------------------
// Main Loop
//--------------------------------------------------
function loop(){
    let w = WIDTH();
    let h = HEIGHT();

    if (tilt_cool > 0) tilt_cool--;

    ctx.clearRect(0,0,w,h);

    // Start Page
    if (!game_started){
        ctx.drawImage(main_bg,0,0,w,h);
        ctx.fillStyle="rgba(255,255,255,0.82)";
        ctx.fillRect(0,0,w,h);
        ctx.fillStyle="#4a1d1d";
        ctx.font="48px sans-serif";
        ctx.textAlign="center";
        ctx.fillText("歡迎來到《小丑躲避球》！", w/2, h/2 - 150);
        ctx.font="28px sans-serif";
        ctx.fillText("請左右傾斜身體來控制小丑躲避皮球！", w/2, h/2 - 80);
        ctx.fillStyle="#333";
        ctx.font="36px sans-serif";
        ctx.fillText("按 S 或點擊開始遊戲", w/2, h/2 + 40);
        requestAnimationFrame(loop);
        return;
    }

    let elapsed = performance.now()/1000 - start_time;
    if (hearts <= 0 || elapsed >= GAME_TIME) game_over = true;

    ctx.drawImage(ice_track, INFO_WIDTH, 0, GAME_WIDTH(), h);

    let px = get_lane_x(player_lane, PLAYER_Y) - player_w/2;

    if (!invincible || Math.floor((performance.now()/150) % 2) == 0){
        ctx.drawImage(penguin, px, PLAYER_Y, player_w, player_h);
    }

    if (!game_over){
        spawn_timer++;
        if (spawn_timer > 40){ spawn_timer = 0; obstacles.push({y:h, lane:Math.floor(Math.random()*3)}); }

        for (let i = obstacles.length -1; i >=0; i--){
            let o = obstacles[i];
            o.y -= obstacle_speed;
            let ox = get_lane_x(o.lane, o.y) - obstacle_w/2;
            ctx.drawImage(iceberg, ox, o.y, obstacle_w, obstacle_h);

            if (px < ox + obstacle_w && px + player_w > ox && PLAYER_Y < o.y + obstacle_h && PLAYER_Y + player_h > o.y){
                if (!invincible){
                    hearts--;
                    invincible = true;
                    invincible_start = performance.now()/1000;
                }
                obstacles.splice(i,1);
            } else if (o.y + obstacle_h < 0){
                obstacles.splice(i,1);
                score +=5;
            }
        }
    }

    if (invincible && performance.now()/1000 - invincible_start > INVINCIBLE_TIME) invincible = false;

    // Info Panel
    ctx.fillStyle = "#deb887";
    ctx.fillRect(0, 0, INFO_WIDTH, h);

    ctx.font = "28px sans-serif";
    const startX = 20;
    const spacing = 5;

    ctx.fillStyle = "#000";
    ctx.fillText("LIVES:", startX, 50);
    let textWidth = ctx.measureText("LIVES:").width;
    ctx.fillStyle = "#ff4d4d";
    ctx.fillText("♥".repeat(hearts), startX + textWidth + spacing, 50);

    ctx.fillStyle = "#000";
    ctx.fillText("SCORE:", startX, 110);
    textWidth = ctx.measureText("SCORE:").width;
    ctx.fillStyle = "#28a745";
    ctx.fillText(score, startX + textWidth + spacing, 110);

    ctx.fillStyle = "#000";
    ctx.fillText("TIME:", startX, 170);
    textWidth = ctx.measureText("TIME:").width;
    ctx.fillStyle = "#007bff";
    ctx.fillText(Math.max(0, Math.floor(GAME_TIME - elapsed)) + "s", startX + textWidth + spacing, 170);

    ctx.fillStyle = "#000";
    ctx.fillText("POSE:", startX, 230);
    textWidth = ctx.measureText("POSE:").width;
    ctx.fillStyle = "#ff9933";
    ctx.fillText(detected ? "Detected" : "No Pose", startX + textWidth + spacing, 230);

    ctx.fillStyle = "#000";
    ctx.fillText("TILT:", startX, 290);
    textWidth = ctx.measureText("TILT:").width;
    ctx.fillStyle = "#6f42c1";
    ctx.fillText(tilt.toFixed(2), startX + textWidth + spacing, 290);

    // Game Over 畫面
    if (game_over){
        ctx.fillStyle="rgba(255,255,255,0.85)";
        ctx.fillRect(0,0,w,h);
        ctx.fillStyle="#500";
        ctx.font="60px sans-serif";
        ctx.textAlign="center";
        ctx.fillText("GAME OVER", w/2, h/2 - 200);
        ctx.font="40px sans-serif";
        ctx.fillStyle="#333";
        ctx.fillText("Final Score: "+score, w/2, h/2 - 130);
        ctx.font="32px sans-serif";
        ctx.fillText("按 R 回到主頁面", w/2, h/2 + 50);

        let stars = elapsed>=50?3 : elapsed>=30?2 : 1;
        for(let i=0;i<stars;i++){
            ctx.drawImage(star, w/2-120+i*80, h/2-50, 70, 70);
        }

        requestAnimationFrame(loop);
        return;
    }

    requestAnimationFrame(loop);
}