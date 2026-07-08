// ===== SkyBlue Flower - Hand Tracking =====
// BAŞLA: DOM yüklendikten sonra

document.addEventListener('DOMContentLoaded', function() {
    
    const video = document.getElementById('webcam');
    const canvas = document.getElementById('flower-canvas');
    const ctx = canvas.getContext('2d');
    const loadingDiv = document.getElementById('loading');
    const debugDiv = document.getElementById('debug');
    let model = null;
    let timeElapsed = 0;

    // Hata kontrolü
    if (!video || !canvas || !ctx) {
        console.error('❌ HTML elementleri bulunamadı! index.html kontrol et.');
        return;
    }

    console.log('✅ Tüm HTML elementleri yüklendi!');

    // Çiçeklerin ekrandaki SABİT konumları (PC için geniş)
    const fixedFlowers = [
        // --- SOL TARAF ---
        { x: 200, y: 200, size: 90, angle: -Math.PI / 2.5, swayPhase: 0 },
        { x: 400, y: 120, size: 110, angle: -Math.PI / 2.0, swayPhase: Math.PI / 4 },
        { x: 600, y: 180, size: 105, angle: -Math.PI / 1.8, swayPhase: Math.PI / 2 },
        { x: 800, y: 260, size: 85, angle: -Math.PI / 1.6, swayPhase: Math.PI },
        
        // --- SAĞ TARAF ---
        { x: 1000, y: 200, size: 90, angle: -Math.PI / 2.5, swayPhase: Math.PI / 3 },
        { x: 1200, y: 140, size: 110, angle: -Math.PI / 2.0, swayPhase: Math.PI * 1.5 },
        { x: 1400, y: 190, size: 105, angle: -Math.PI / 1.8, swayPhase: Math.PI * 0.75 },
        { x: 1600, y: 270, size: 85, angle: -Math.PI / 1.6, swayPhase: Math.PI * 2 }
    ];

    // Branching points - daha organize yapı
    const branchingPoints = [
        { x: 450, y: 500, flowerIndices: [0, 1, 2, 3], swayPhase: 0 },
        { x: 1200, y: 500, flowerIndices: [4, 5, 6, 7], swayPhase: Math.PI }
    ];

    const baseRootX = 900;
    const baseRootY = 800;

    let bloomRatioSmoothed = 0.2;
    const smoothingFactor = 0.12;

    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    // Kamerayı başlat
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ 
            video: { 
                width: 640, 
                height: 480
            } 
        })
        .then(function(stream) {
            video.srcObject = stream;
            
            video.addEventListener('loadeddata', async () => {
                console.log("✅ Kamera aktif, model yükleniyor...");
                try {
                    model = await handpose.load();
                    console.log("✅ Model hazır!");
                    if (loadingDiv) loadingDiv.style.display = 'none';
                    predict();
                } catch (err) {
                    console.error("❌ Model yükleme hatası:", err);
                    if (loadingDiv) loadingDiv.innerHTML = '❌ Model yüklenemedi. Sayfayı yenileyin.';
                }
            });
        })
        .catch(function(error) {
            console.error("❌ Kamera hatası:", error);
            if (loadingDiv) loadingDiv.innerHTML = '❌ Kamera açılamadı. Kamera ayarlarını kontrol et.';
        });
    }

    async function predict() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        timeElapsed += 0.016; // ~60fps

        let bloomRatio = 0.2;

        if (model) {
            let predictions = [];
            try {
                predictions = await model.estimateHands(video);
            } catch (e) {
                console.error("Tahmin hatası:", e);
            }

            if (predictions.length > 0) {
                const hand = predictions[0].landmarks;

                // Koordinat dönüştürme
                const getX = (pt) => canvas.width - (pt[0] / video.videoWidth) * canvas.width;
                const getY = (pt) => (pt[1] / video.videoHeight) * canvas.height;

                const thumbX = getX(hand[4]);
                const thumbY = getY(hand[4]);
                const indexX = getX(hand[8]);
                const indexY = getY(hand[8]);

                // Mesafe hesaplama
                const dx = thumbX - indexX;
                const dy = thumbY - indexY;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                bloomRatio = (distance - 30) / 120;
                if (bloomRatio < 0.2) bloomRatio = 0.2;
                if (bloomRatio > 1.3) bloomRatio = 1.3;

                // Smoothing
                bloomRatioSmoothed = bloomRatioSmoothed + (bloomRatio - bloomRatioSmoothed) * smoothingFactor;

                // Debug info
                if (debugDiv) {
                    debugDiv.innerHTML = `
                        <p>Distance: ${distance.toFixed(0)}px</p>
                        <p>Bloom: ${bloomRatioSmoothed.toFixed(2)}</p>
                        <p>Hand: (${Math.floor(thumbX)}, ${Math.floor(thumbY)})</p>
                    `;
                }
            }
        }

        drawFixedCyberGarden(bloomRatioSmoothed);
        requestAnimationFrame(predict);
    }

    function drawFixedCyberGarden(bloom) {
        // === 1. STAGE: CONNECTED BRANCHES (GÖLGELI 3D) ===
        drawConnectedBranches(bloom);

        // === 2. STAGE: ÇIÇEKLER (GERÇEKÇİ YAPRAKLAR + BEYAZ PARILTISI) ===
        drawFlowers(bloom);
    }

    function drawConnectedBranches(bloom) {
        ctx.save();

        // Ana gövde (base'den branching points'e)
        const mainBranches = [
            { startX: baseRootX, startY: baseRootY, endX: branchingPoints[0].x, endY: branchingPoints[0].y, phase: 0 },
            { startX: baseRootX, startY: baseRootY, endX: branchingPoints[1].x, endY: branchingPoints[1].y, phase: Math.PI }
        ];

        mainBranches.forEach(branch => {
            drawBranchWithShadow(branch.startX, branch.startY, branch.endX, branch.endY, 12, 'main', bloom, branch.phase);
        });

        // Her branching point'ten çiçeklere giden dallar
        branchingPoints.forEach(branchPoint => {
            branchPoint.flowerIndices.forEach((flowerIdx) => {
                const flower = fixedFlowers[flowerIdx];
                drawBranchWithShadow(branchPoint.x, branchPoint.y, flower.x, flower.y, 7, 'secondary', bloom, flower.swayPhase);
            });
        });

        ctx.restore();
    }

    function drawBranchWithShadow(fromX, fromY, toX, toY, lineWidth, type, bloom, swayPhase) {
        // Rüzgar efekti - dallar hafif sallanıyor
        const swayAmount = Math.sin(timeElapsed * 1.5 + swayPhase) * 15;
        
        // Kontrol noktası (rüzgarla hareket)
        const ctrlX = fromX + (toX - fromX) * 0.5 + swayAmount;
        const ctrlY = fromY + (toY - fromY) * 0.5;

        // === GÖLGELİ DAL (3D derinlik) ===
        // Gölge (koyu, ofset)
        ctx.strokeStyle = 'rgba(10, 40, 20, 0.6)';
        ctx.lineWidth = lineWidth + 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        ctx.moveTo(fromX + 2, fromY + 2);
        ctx.quadraticCurveTo(ctrlX + 2, ctrlY + 2, toX + 2, toY + 2);
        ctx.stroke();

        // === ANA DAL (Parlak yeşil) ===
        ctx.strokeStyle = 'rgba(30, 120, 50, 0.95)';
        ctx.lineWidth = lineWidth;

        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, toX, toY);
        ctx.stroke();

        // === CYAN REFLECTION (çiçeklerden yansıma) ===
        // Bloom oranına göre cyan ışık yansıması
        const cyanIntensity = bloom * 0.3;
        ctx.strokeStyle = `rgba(0, 191, 255, ${cyanIntensity * 0.4})`;
        ctx.lineWidth = lineWidth - 2;
        ctx.shadowBlur = 10;
        ctx.shadowColor = 'rgba(0, 191, 255, 0.4)';

        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, toX, toY);
        ctx.stroke();

        ctx.shadowBlur = 0;
    }

    function drawFlowers(bloom) {
        fixedFlowers.forEach(flower => {
            // === BEYAZ PARILTISI (TABANINDA) ===
            ctx.save();
            ctx.shadowBlur = 40;
            ctx.shadowColor = '#ffffff';
            ctx.globalAlpha = 0.9;
            
            const whiteShine = ctx.createRadialGradient(
                flower.x, flower.y, 0,
                flower.x, flower.y, flower.size * 0.4
            );
            whiteShine.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
            whiteShine.addColorStop(0.3, 'rgba(255, 255, 255, 0.5)');
            whiteShine.addColorStop(0.7, 'rgba(255, 255, 255, 0.1)');
            whiteShine.addColorStop(1, 'rgba(255, 255, 255, 0)');
            
            ctx.fillStyle = whiteShine;
            ctx.beginPath();
            ctx.arc(flower.x, flower.y, flower.size * 0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // === MAVİ GÖBEK (ORTA) - DAHA PARLAK CYAN ===
            ctx.save();
            ctx.shadowBlur = 40;
            ctx.shadowColor = '#00bfff';
            
            const coreGrad = ctx.createRadialGradient(
                flower.x, flower.y, 0,
                flower.x, flower.y, flower.size * 0.22
            );
            coreGrad.addColorStop(0, 'rgba(150, 240, 255, 1)'); // Daha parlak cyan
            coreGrad.addColorStop(0.5, 'rgba(0, 191, 255, 0.98)');
            coreGrad.addColorStop(1, 'rgba(0, 100, 150, 0.4)');
            
            ctx.fillStyle = coreGrad;
            ctx.beginPath();
            ctx.arc(flower.x, flower.y, flower.size * 0.22, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // === GERÇEKÇİ MAVİ YAPRAKLAR (DAHA CANLI CYAN) ===
            ctx.save();
            ctx.shadowBlur = 35;
            ctx.shadowColor = '#00bfff';

            // İki katmanla daha yoğun görünsün
            const petalLayers = [
                { count: 7, radiusRatio: 1.35, opacity: 0.8 },
                { count: 9, radiusRatio: 1.05, opacity: 0.95 }
            ];

            petalLayers.forEach((layer, layerIdx) => {
                for (let i = 0; i < layer.count; i++) {
                    const angle = (i / layer.count) * Math.PI * 2;
                    const offset = ((i / (layer.count - 1)) - 0.5) * (Math.PI / 1.4);
                    
                    // Bloom efektiyle açılma
                    const petalAngle = flower.angle + offset * bloom + angle;
                    const petalLen = flower.size * layer.radiusRatio;

                    const petalTipX = flower.x + Math.cos(petalAngle) * petalLen;
                    const petalTipY = flower.y + Math.sin(petalAngle) * petalLen;

                    // Yaprak gradient - DAHA CANLI CYAN
                    const gradient = ctx.createLinearGradient(flower.x, flower.y, petalTipX, petalTipY);
                    
                    if (layerIdx === 0) {
                        // Dış katman - soluk
                        gradient.addColorStop(0, 'rgba(10, 70, 150, 0.8)');
                        gradient.addColorStop(0.5, 'rgba(0, 140, 230, 0.7)');
                        gradient.addColorStop(1, 'rgba(120, 210, 255, 0.3)');
                    } else {
                        // İç katman - ÇAAAOK parlak cyan
                        gradient.addColorStop(0, 'rgba(0, 120, 210, 1)');
                        gradient.addColorStop(0.2, 'rgba(80, 200, 255, 1)');
                        gradient.addColorStop(0.5, 'rgba(150, 230, 255, 0.95)');
                        gradient.addColorStop(0.8, 'rgba(180, 240, 255, 0.85)');
                        gradient.addColorStop(1, 'rgba(220, 250, 255, 0.4)');
                    }

                    ctx.fillStyle = gradient;

                    // Organik yaprak şekli
                    ctx.beginPath();
                    ctx.moveTo(flower.x, flower.y);

                    const leftAngle = petalAngle + 0.38;
                    const leftDist = petalLen * 0.52;
                    const leftX = flower.x + Math.cos(leftAngle) * leftDist;
                    const leftY = flower.y + Math.sin(leftAngle) * leftDist;

                    const rightAngle = petalAngle - 0.38;
                    const rightDist = petalLen * 0.52;
                    const rightX = flower.x + Math.cos(rightAngle) * rightDist;
                    const rightY = flower.y + Math.sin(rightAngle) * rightDist;

                    // Yaprak çizme
                    ctx.quadraticCurveTo(leftX, leftY, petalTipX, petalTipY);
                    ctx.quadraticCurveTo(rightX, rightY, flower.x, flower.y);
                    ctx.fill();
                }
            });

            ctx.restore();
        });
    }

}); // SONU: DOMContentLoaded