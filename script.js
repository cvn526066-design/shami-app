class MineGame {
    constructor() {
        this.balance = 1000.00;
        this.betAmount = 10.00;
        this.currentMultiplier = 1.00;
        this.minesCount = 3;
        this.gemsFound = 0;
        this.gameActive = false;
        this.gameStarted = false;
        this.mines = [];
        this.revealedCells = [];
        this.totalCells = 25; // 5x5 grid
        
        this.multiplierTable = {
            1: [1.03, 1.07, 1.12, 1.18, 1.24, 1.32, 1.41, 1.51, 1.63, 1.77, 1.94, 2.14, 2.39, 2.69, 3.09, 3.61, 4.30, 5.27, 6.66, 8.88, 12.51, 19.66, 35.04, 87.60],
            3: [1.08, 1.17, 1.28, 1.40, 1.54, 1.71, 1.92, 2.17, 2.48, 2.85, 3.32, 3.91, 4.67, 5.68, 7.02, 8.91, 11.69, 15.96, 22.82, 34.24, 57.03, 114.07, 341.20],
            5: [1.13, 1.29, 1.48, 1.71, 2.00, 2.38, 2.85, 3.48, 4.32, 5.47, 7.13, 9.56, 13.18, 18.97, 28.46, 45.54, 79.69, 159.38, 383.14, 1277.13, 6385.66],
            10: [1.32, 1.75, 2.38, 3.30, 4.69, 6.89, 10.61, 17.18, 29.57, 55.32, 115.26, 269.28, 717.41, 2390.47, 10757.11, 71713.40, 956848.68],
            15: [1.86, 2.97, 5.09, 9.44, 19.34, 42.25, 98.58, 254.68, 764.05, 2675.16, 11187.16, 55935.80, 372905.34, 4294553.85],
            20: [4.12, 8.25, 18.56, 46.41, 132.60, 442.01, 1768.05, 8840.23, 61881.59, 618815.92, 9282238.80]
        };

        this.init();
    }

    init() {
        this.updateDisplay();
        this.generateBoard();
        this.addEventListeners();
        this.loadSounds();
    }

    loadSounds() {
        // Create audio context for sound effects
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

        // Initialize audio context on first user interaction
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

    startGame() {
        if (this.betAmount > this.balance) {
            this.showStatus('Insufficient balance!', 'error');
            return;
        }

        if (this.betAmount <= 0) {
            this.showStatus('Please enter a valid bet amount!', 'error');
            return;
        }

        this.balance -= this.betAmount;
        this.gameActive = true;
        this.gameStarted = true;
        this.gemsFound = 0;
        this.currentMultiplier = 1.00;
        this.revealedCells = [];
        
        this.placeMines();
        this.updateDisplay();
        this.updateButtons();
        this.showStatus('Game started! Click cells to reveal gems. Avoid the mines!', 'info');
        
        this.playSound(440, 0.1); // Start game sound
    }

    cellClicked(index) {
        if (!this.gameActive || this.revealedCells.includes(index)) {
            return;
        }

        const cell = document.querySelector(`[data-index="${index}"]`);
        cell.classList.add('revealed');
        this.revealedCells.push(index);

        if (this.mines.includes(index)) {
            // Mine hit!
            cell.classList.add('mine');
            cell.innerHTML = '💣';
            this.gameActive = false;
            this.gameOver(false);
            this.playSound(200, 0.5, 'sawtooth', 0.2); // Mine explosion sound
            this.revealAllMines();
        } else {
            // Gem found!
            cell.classList.add('gem');
            cell.innerHTML = '💎';
            this.gemsFound++;
            this.calculateMultiplier();
            this.updateDisplay();
            this.showStatus(`Gem found! Multiplier: ${this.currentMultiplier.toFixed(2)}x`, 'success');
            this.playSound(800, 0.2); // Gem found sound
            this.addSparkleEffect(cell);

            if (this.gemsFound >= this.totalCells - this.minesCount) {
                // All gems found!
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

    cashOut() {
        if (!this.gameActive || this.gemsFound === 0) {
            return;
        }

        const winAmount = this.betAmount * this.currentMultiplier;
        this.balance += winAmount;
        this.gameActive = false;
        this.gameOver(true, winAmount);
        this.playSound(600, 0.3, 'triangle', 0.15); // Cash out sound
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
        finalMultiplier.textContent = this.currentMultiplier.toFixed(2) + 'x';

        if (won) {
            const winAmount = cashOutAmount || this.betAmount * this.currentMultiplier;
            modalTitle.innerHTML = '🎉 You Won!';
            modalTitle.style.color = '#00ff88';
            modalMessage.textContent = cashOutAmount ? 'You cashed out successfully!' : 'You found all the gems!';
            finalResult.textContent = `+$${winAmount.toFixed(2)}`;
            finalResult.style.color = '#00ff88';
        } else {
            modalTitle.innerHTML = '💥 Game Over!';
            modalTitle.style.color = '#ff4757';
            modalMessage.textContent = 'You hit a mine!';
            finalResult.textContent = `-$${this.betAmount.toFixed(2)}`;
            finalResult.style.color = '#ff4757';
        }

        this.updateDisplay();
        modal.style.display = 'block';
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
        this.showStatus('Set your bet and click Start Game to begin!', 'info');
    }

    adjustBet(multiplier) {
        this.betAmount = parseFloat((this.betAmount * multiplier).toFixed(2));
        this.betAmount = Math.max(0.01, Math.min(this.balance, this.betAmount));
        document.getElementById('bet-amount').value = this.betAmount.toFixed(2);
        this.updateDisplay();
    }

    setBet(amount) {
        this.betAmount = Math.min(amount, this.balance);
        document.getElementById('bet-amount').value = this.betAmount.toFixed(2);
        this.updateDisplay();
    }

    updateDisplay() {
        document.getElementById('balance').textContent = this.balance.toFixed(2);
        document.getElementById('current-multiplier').textContent = this.currentMultiplier.toFixed(2) + 'x';
        document.getElementById('potential-win').textContent = '$' + (this.betAmount * this.currentMultiplier).toFixed(2);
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
            resetBtn.style.display = 'block';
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
        
        // Remove existing type classes
        statusElement.classList.remove('status-info', 'status-success', 'status-error');
        
        // Add appropriate class
        statusElement.classList.add(`status-${type}`);
        
        // Auto-clear success/error messages
        if (type !== 'info') {
            setTimeout(() => {
                if (!this.gameActive && !this.gameStarted) {
                    this.showStatus('Set your bet and click Start Game to begin!', 'info');
                } else if (this.gameActive) {
                    this.showStatus('Game in progress... Click cells to reveal gems!', 'info');
                }
            }, 3000);
        }
    }
}

// Global functions for HTML onclick events
let game;

function startGame() {
    game.startGame();
}

function cashOut() {
    game.cashOut();
}

function resetGame() {
    game.resetGame();
}

function closeModal() {
    game.closeModal();
}

function adjustBet(multiplier) {
    game.adjustBet(multiplier);
}

function setBet(amount) {
    game.setBet(amount);
}

// Initialize game when page loads
document.addEventListener('DOMContentLoaded', () => {
    game = new MineGame();
});

// Add CSS classes for status styling
const statusStyles = `
.status-info p { color: #8892b0; }
.status-success { 
    background: rgba(0, 255, 136, 0.1); 
    border-color: rgba(0, 255, 136, 0.3); 
}
.status-success p { color: #00ff88; }
.status-error { 
    background: rgba(255, 71, 87, 0.1); 
    border-color: rgba(255, 71, 87, 0.3); 
}
.status-error p { color: #ff4757; }
`;

// Add status styles to document
const styleSheet = document.createElement('style');
styleSheet.textContent = statusStyles;
document.head.appendChild(styleSheet);

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (!game) return;
    
    switch(e.key) {
        case 'Enter':
            if (!game.gameActive && !game.gameStarted) {
                game.startGame();
            }
            break;
        case 'Escape':
            if (game.gameActive) {
                game.resetGame();
            }
            break;
        case ' ':
            if (game.gameActive && game.gemsFound > 0) {
                e.preventDefault();
                game.cashOut();
            }
            break;
    }
});

// Auto-save balance to localStorage
setInterval(() => {
    if (game) {
        localStorage.setItem('mineGameBalance', game.balance.toString());
    }
}, 5000);

// Load saved balance on game start
document.addEventListener('DOMContentLoaded', () => {
    const savedBalance = localStorage.getItem('mineGameBalance');
    if (savedBalance && game) {
        game.balance = parseFloat(savedBalance);
        game.updateDisplay();
    }
});
