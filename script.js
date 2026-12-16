class MineGame {
    constructor() {
        this.balance = 0;
        this.betAmount = 10;
        this.currentMultiplier = 1.00;
        this.minesCount = 3;
        this.gemsFound = 0;
        this.gameActive = false;
        this.gameStarted = false;
        this.mines = [];
        this.revealedCells = [];
        this.totalCells = 25;
        
        // جدول المضاعفات (معدل - نسبة ربح منخفضة)
        this.multiplierTable = {
            1: [1.02, 1.04, 1.07, 1.10, 1.14, 1.18, 1.23, 1.28, 1.34, 1.41, 1.49, 1.58, 1.68, 1.80, 1.94, 2.10, 2.28, 2.50, 2.76, 3.07, 3.45, 3.92, 4.52, 5.30],
            3: [1.05, 1.11, 1.18, 1.26, 1.35, 1.46, 1.58, 1.72, 1.88, 2.07, 2.29, 2.55, 2.86, 3.23, 3.68, 4.23, 4.91, 5.76, 6.84, 8.23, 10.07, 12.58, 16.15, 21.38],
            5: [1.08, 1.17, 1.28, 1.40, 1.54, 1.71, 1.90, 2.13, 2.40, 2.73, 3.12, 3.60, 4.18, 4.89, 5.78, 6.90, 8.34, 10.21, 12.71, 16.11, 20.88, 27.69, 37.78, 53.30],
            10: [1.20, 1.45, 1.77, 2.18, 2.71, 3.41, 4.33, 5.57, 7.26, 9.59, 12.85, 17.49, 24.19, 34.07, 48.95, 71.87, 107.80, 166.60, 266.56, 444.27, 777.48, 1443.91, 2887.81, 6497.57],
            15: [1.45, 2.03, 2.90, 4.22, 6.27, 9.54, 14.86, 23.70, 38.70, 65.19, 113.21, 203.77, 381.10, 744.00, 1520.42, 3269.90, 7451.77, 18273.12, 48861.15, 146583.45],
            20: [2.20, 4.63, 10.00, 22.28, 51.28, 122.05, 301.07, 775.31, 2103.25, 6080.42, 19001.32, 64604.48, 242266.80, 1015119.55, 4865364.51, 27367675.36, 195483395.42]
        };

        this.init();
    }

    async init() {
        await this.waitForFirebase();
        
        if (!window.currentUser) {
            console.log("No user logged in");
            return;
        }
        
        this.balance = window.currentUserPoints || 0;
        this.updateDisplay();
        this.generateBoard();
        this.addEventListeners();
        this.loadSounds();
    }

    waitForFirebase() {
        return new Promise((resolve) => {
            if (window.currentUser) {
                resolve();
            } else {
                document.addEventListener("firebaseReady", resolve, { once: true });
            }
        });
    }

    loadSounds() {
        this.audioContext = null;
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.log('Audio not supported');
        }
    }

    playSound(frequency, duration, type = 'sine', volume = 0.1) {
        if (!this.audioContext) return;
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        oscillator.frequency.value = frequency;
        oscillator.type = type;
        gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + duration);
    }

    addEventListeners() {
        document.getElementById('bet-amount').addEventListener('input', (e) => {
            this.betAmount = parseFloat(e.target.value) || 0;
            this.updateDisplay();
        });

        document.getElementById('mines-count').addEventListener('change', (e) => {
            this.minesCount = parseInt(e.target.value);
            this.updateDisplay();
        });

        document.addEventListener('click', () => {
            if (this.audioContext && this.audioContext.state === 'suspended') {
                this.audioContext.resume();
            }
        }, { once: true });
    }

    generateBoard() {
        const board = document.getElementById('game-board');
        board.innerHTML = '';
        for (let i = 0; i < this.totalCells; i++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            cell.dataset.index = i;
            cell.addEventListener('click', () => this.cellClicked(i));
            board.appendChild(cell);
        }
    }

    placeMines() {
        this.mines = [];
        const availablePositions = Array.from({length: this.totalCells}, (_, i) => i);
        for (let i = 0; i < this.minesCount; i++) {
            const randomIndex = Math.floor(Math.random() * availablePositions.length);
            this.mines.push(availablePositions[randomIndex]);
            availablePositions.splice(randomIndex, 1);
        }
    }

    async startGame() {
        if (this.betAmount > this.balance) {
            this.showStatus('نقاطك غير كافية!', 'error');
            return;
        }
        if (this.betAmount < 10) {
            this.showStatus('الحد الأدنى للرهان هو 10 نقاط!', 'error');
            return;
        }

        try {
            const user = window.currentUser;
            const { doc, runTransaction } = window.firebaseFunctions;
            const db = window.firebaseDb;
            
            await runTransaction(db, async (transaction) => {
                const userRef = doc(db, "users", user.uid);
                const userSnap = await transaction.get(userRef);
                if (!userSnap.exists()) throw new Error("المستخدم غير موجود.");
                const data = userSnap.data();
                const oldPoints = Number(data.points || 0);
                if (oldPoints < this.betAmount) throw new Error("رصيد غير كافٍ.");
                transaction.update(userRef, {
                    points: oldPoints - this.betAmount,
                    totalPoints: (Number(data.totalPoints ?? oldPoints)) - this.betAmount
                });
            });
            
            this.balance -= this.betAmount;
            window.currentUserPoints = this.balance;
        } catch (e) {
            console.error(e);
            this.showStatus('حدث خطأ: ' + e.message, 'error');
            return;
        }

        this.gameActive = true;
        this.gameStarted = true;
        this.gemsFound = 0;
        this.currentMultiplier = 1.00;
        this.revealedCells = [];
        
        this.placeMines();
        this.updateDisplay();
        this.updateButtons();
        this.showStatus('ابدأ! اضغط على المربعات لكشف الجواهر!', 'info');
        this.playSound(440, 0.1);
    }

    cellClicked(index) {
        if (!this.gameActive || this.revealedCells.includes(index)) return;

        const cell = document.querySelector(`[data-index="${index}"]`);
        cell.classList.add('revealed');
        this.revealedCells.push(index);

        if (this.mines.includes(index)) {
            cell.classList.add('mine');
            cell.innerHTML = '💣';
            this.gameActive = false;
            this.gameOver(false);
            this.playSound(200, 0.5, 'sawtooth', 0.2);
            this.revealAllMines();
        } else {
            cell.classList.add('gem');
            cell.innerHTML = '💎';
            this.gemsFound++;
            this.calculateMultiplier();
            this.updateDisplay();
            this.updateButtons();
            this.showStatus(`جوهرة! المضاعف: ${this.currentMultiplier.toFixed(2)}x`, 'success');
            this.playSound(800, 0.2);
            this.addSparkleEffect(cell);

            if (this.gemsFound >= this.totalCells - this.minesCount) {
                this.gameActive = false;
                this.gameOver(true);
            }
        }
    }

    addSparkleEffect(cell) {
        for (let i = 0; i < 5; i++) {
            setTimeout(() => {
                const sparkle = document.createElement('div');
                sparkle.className = 'sparkle';
                sparkle.style.left = Math.random() * 60 + 10 + 'px';
                sparkle.style.top = Math.random() * 60 + 10 + 'px';
                cell.appendChild(sparkle);
                setTimeout(() => sparkle.remove(), 1500);
            }, i * 100);
        }
    }

    calculateMultiplier() {
        if (this.multiplierTable[this.minesCount] && this.gemsFound > 0) {
            this.currentMultiplier = this.multiplierTable[this.minesCount][this.gemsFound - 1] || 1;
        }
    }

    revealAllMines() {
        this.mines.forEach(mineIndex => {
            if (!this.revealedCells.includes(mineIndex)) {
                const cell = document.querySelector(`[data-index="${mineIndex}"]`);
                setTimeout(() => {
                    cell.classList.add('mine', 'revealed');
                    cell.innerHTML = '💣';
                }, Math.random() * 1000);
            }
        });
    }

    async cashOut() {
        if (!this.gameActive || this.gemsFound === 0) return;

        const winAmount = Math.floor(this.betAmount * this.currentMultiplier);
        
        try {
            const user = window.currentUser;
            const { doc, runTransaction } = window.firebaseFunctions;
            const db = window.firebaseDb;
            
            await runTransaction(db, async (transaction) => {
                const userRef = doc(db, "users", user.uid);
                const userSnap = await transaction.get(userRef);
                if (!userSnap.exists()) throw new Error("المستخدم غير موجود.");
                const data = userSnap.data();
                const oldPoints = Number(data.points || 0);
                transaction.update(userRef, {
                    points: oldPoints + winAmount,
                    totalPoints: (Number(data.totalPoints ?? oldPoints)) + winAmount
                });
            });
            
            this.balance += winAmount;
            window.currentUserPoints = this.balance;
        } catch (e) {
            console.error(e);
            this.showStatus('حدث خطأ: ' + e.message, 'error');
            return;
        }

        this.gameActive = false;
        this.gameOver(true, winAmount);
        this.playSound(600, 0.3, 'triangle', 0.15);
    }

    gameOver(won, cashOutAmount = null) {
        this.gameActive = false;
        this.updateButtons();

        const modal = document.getElementById('game-over-modal');
        const modalTitle = document.getElementById('modal-title');
        const modalMessage = document.getElementById('modal-message');
        const finalGems = document.getElementById('final-gems');
        const finalMultiplier = document.getElementById('final-multiplier');
        const finalResult = document.getElementById('final-result');

        finalGems.textContent = this.gemsFound;
        finalMultiplier.textContent = this.currentMultiplier.toFixed(2) + '×';

        if (won) {
            const winAmount = cashOutAmount || Math.floor(this.betAmount * this.currentMultiplier);
            modalTitle.innerHTML = '🎉 مبروك! ربحت!';
            modalTitle.style.color = '#00ff88';
            modalMessage.textContent = cashOutAmount ? 'لقد سحبت أرباحك بنجاح!' : 'لقد وجدت كل الجواهر!';
            finalResult.textContent = `+${winAmount} نقطة`;
            finalResult.style.color = '#00ff88';
        } else {
            modalTitle.innerHTML = '💥 خسرت!';
            modalTitle.style.color = '#ff4757';
            modalMessage.textContent = 'لقد أصبت بقنبلة!';
            finalResult.textContent = `-${this.betAmount} نقطة`;
            finalResult.style.color = '#ff4757';
            
            this.updateAdminBettingProfit(this.betAmount);
        }

        this.updateDisplay();
        modal.style.display = 'block';
    }

    async updateAdminBettingProfit(amount) {
        try {
            const { doc, runTransaction } = window.firebaseFunctions;
            const db = window.firebaseDb;
            const adminUid = window.firebaseAdminUid;
            const user = window.currentUser;
            
            if (user.uid === adminUid) return;
            
            await runTransaction(db, async (transaction) => {
                const adminRef = doc(db, "users", adminUid);
                const adminSnap = await transaction.get(adminRef);
                const adminData = adminSnap.exists() ? adminSnap.data() : {};
                const oldProfit = Number(adminData.bettingProfit || 0);
                transaction.update(adminRef, {
                    bettingProfit: oldProfit + amount
                });
            });
        } catch (e) {
            console.error("Betting profit update error:", e);
        }
    }

    closeModal() {
        document.getElementById('game-over-modal').style.display = 'none';
        this.resetGame();
    }

    resetGame() {
        this.gameActive = false;
        this.gameStarted = false;
        this.gemsFound = 0;
        this.currentMultiplier = 1.00;
        this.revealedCells = [];
        this.mines = [];
        
        this.generateBoard();
        this.updateDisplay();
        this.updateButtons();
        this.showStatus('حدد مبلغ الرهان واضغط "ابدأ اللعب"', 'info');
    }

    adjustBet(multiplier) {
        this.betAmount = Math.floor(this.betAmount * multiplier);
        this.betAmount = Math.max(10, Math.min(this.balance, this.betAmount));
        document.getElementById('bet-amount').value = this.betAmount;
        this.updateDisplay();
    }

    setBet(amount) {
        this.betAmount = Math.min(amount, this.balance);
        document.getElementById('bet-amount').value = this.betAmount;
        this.updateDisplay();
    }

    updateDisplay() {
        document.getElementById('balance').textContent = this.balance;
        document.getElementById('current-multiplier').textContent = this.currentMultiplier.toFixed(2) + '×';
        document.getElementById('potential-win').textContent = Math.floor(this.betAmount * this.currentMultiplier) + ' نقطة';
        document.getElementById('gems-found').textContent = this.gemsFound;
    }

    updateButtons() {
        const startBtn = document.getElementById('start-game');
        const cashOutBtn = document.getElementById('cash-out');
        const resetBtn = document.getElementById('reset-game');
        const betInput = document.getElementById('bet-amount');
        const minesSelect = document.getElementById('mines-count');

        if (this.gameActive) {
            startBtn.style.display = 'none';
            cashOutBtn.style.display = this.gemsFound > 0 ? 'block' : 'none';
            resetBtn.style.display = 'none';
            betInput.disabled = true;
            minesSelect.disabled = true;
        } else {
            startBtn.style.display = this.gameStarted ? 'none' : 'block';
            cashOutBtn.style.display = 'none';
            resetBtn.style.display = this.gameStarted ? 'block' : 'none';
            betInput.disabled = false;
            minesSelect.disabled = false;
        }
    }

    showStatus(message, type = 'info') {
        const statusElement = document.getElementById('game-status');
        const statusText = statusElement.querySelector('p');
        statusText.textContent = message;
        statusElement.classList.remove('status-info', 'status-success', 'status-error');
        statusElement.classList.add(`status-${type}`);
        
        if (type !== 'info') {
            setTimeout(() => {
                if (!this.gameActive && !this.gameStarted) {
                    this.showStatus('حدد مبلغ الرهان واضغط "ابدأ اللعب"', 'info');
                } else if (this.gameActive) {
                    this.showStatus('اللعبة جارية... اضغط على المربعات!', 'info');
                }
            }, 3000);
        }
    }
}

let game;
function startGame() { game.startGame(); }
function cashOut() { game.cashOut(); }
function resetGame() { game.resetGame(); }
function closeModal() { game.closeModal(); }
function adjustBet(multiplier) { game.adjustBet(multiplier); }
function setBet(amount) { game.setBet(amount); }

document.addEventListener('firebaseReady', () => {
    game = new MineGame();
});

const statusStyles = `
.status-info p { color: #8892b0; }
.status-success { background: rgba(0, 255, 136, 0.1); border-color: rgba(0, 255, 136, 0.3); }
.status-success p { color: #00ff88; }
.status-error { background: rgba(255, 71, 87, 0.1); border-color: rgba(255, 71, 87, 0.3); }
.status-error p { color: #ff4757; }
`;
const styleSheet = document.createElement('style');
styleSheet.textContent = statusStyles;
document.head.appendChild(styleSheet);
