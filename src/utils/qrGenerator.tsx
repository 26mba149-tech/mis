import React from 'react';

/**
 * Deterministic Vector QR Matrix Generator
 * Generates an authentic matrix pattern with standard QR finder patterns at top-left, top-right, and bottom-left.
 */
export function generateQRMatrix(text: string, size = 25): boolean[][] {
  const matrix: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  // Helper to draw standard QR finder pattern (7x7)
  const drawFinderPattern = (startRow: number, startCol: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if (
          r === 0 || r === 6 || c === 0 || c === 6 || // Outer ring
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)      // Inner solid square
        ) {
          matrix[startRow + r][startCol + c] = true;
        } else {
          matrix[startRow + r][startCol + c] = false;
        }
      }
    }
  };

  // 1. Top-Left finder
  drawFinderPattern(0, 0);
  // 2. Top-Right finder
  drawFinderPattern(0, size - 7);
  // 3. Bottom-Left finder
  drawFinderPattern(size - 7, 0);

  // Timing patterns (horizontal & vertical alternating)
  for (let i = 8; i < size - 8; i++) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }

  // Deterministic pseudo-random payload encoding based on input text hash
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }

  // Populate data modules avoiding finder regions
  let seed = Math.abs(hash) + 12345;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      const inTiming = (r === 6 && c >= 8 && c < size - 8) || (c === 6 && r >= 8 && r < size - 8);

      if (!inTopLeft && !inTopRight && !inBottomLeft && !inTiming) {
        seed = (seed * 9301 + 49297) % 233280;
        matrix[r][c] = (seed / 233280) > 0.45;
      }
    }
  }

  return matrix;
}

interface QRCodeSVGProps {
  value: string;
  size?: number;
  className?: string;
  bgColor?: string;
  fgColor?: string;
}

export const QRCodeSVG: React.FC<QRCodeSVGProps> = ({
  value,
  size = 180,
  className = '',
  bgColor = '#ffffff',
  fgColor = '#0f172a',
}) => {
  const matrix = React.useMemo(() => generateQRMatrix(value, 25), [value]);
  const matrixSize = matrix.length;
  const cellSize = size / matrixSize;

  return (
    <div
      className={`inline-block p-3 bg-white rounded-xl shadow-xs border border-slate-200 ${className}`}
      style={{ width: size + 24, height: size + 24 }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <rect width={size} height={size} fill={bgColor} />
        {matrix.map((row, r) =>
          row.map((cell, c) => {
            if (!cell) return null;
            return (
              <rect
                key={`${r}-${c}`}
                x={c * cellSize}
                y={r * cellSize}
                width={cellSize + 0.4}
                height={cellSize + 0.4}
                fill={fgColor}
                rx={cellSize > 6 ? 0.8 : 0}
              />
            );
          })
        )}
      </svg>
    </div>
  );
};

export function formatTime24(dateString: string): string {
  try {
    const d = new Date(dateString);
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return dateString;
  }
}

export function formatDate(dateString: string): string {
  try {
    const d = new Date(dateString);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
}

export function generate6DigitCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}
