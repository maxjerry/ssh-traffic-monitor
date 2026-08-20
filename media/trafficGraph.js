(function () {
  const vscode = acquireVsCodeApi();
  const MAX_DATA_POINTS = 60;
  const UP_COLOR = "#4CAF50";
  const DOWN_COLOR = "#2196F3";

  class TrafficGraph {
    constructor() {
      this.timestamps = [];
      this.uploadData = [];
      this.downloadData = [];
      this.canvas = document.getElementById("bandwidthChart");
      this.ctx = this.canvas.getContext("2d");
      this.hoverIndex = -1;
      this.plot = { left: 0, top: 0, width: 0, height: 0 };
      this.resizeObserver = new ResizeObserver(() => this.draw());
      this.resizeObserver.observe(this.canvas.parentElement);
      this.canvas.addEventListener("mousemove", (event) => this.onMove(event));
      this.canvas.addEventListener("mouseleave", () => {
        this.hoverIndex = -1;
        this.draw();
      });
      this.setupMessageListener();
      this.draw();
    }

    formatBytes(value, decimals = 2) {
      if (!Number.isFinite(value) || value <= 0) {
        return "0 B";
      }
      const units = ["B", "KB", "MB", "GB", "TB"];
      const precision = decimals < 0 ? 0 : decimals;
      const unitIndex = Math.min(
        Math.max(Math.floor(Math.log(value) / Math.log(1024)), 0),
        units.length - 1
      );
      const scaled = value / Math.pow(1024, unitIndex);
      return `${parseFloat(scaled.toFixed(precision))} ${units[unitIndex]}`;
    }

    formatBps(value) {
      return `${this.formatBytes(value)}/s`;
    }

    axisTime(label) {
      const parts = String(label || "").split(":");
      return parts.length === 3 ? `${parts[1]}:${parts[2]}` : label;
    }

    updateData(sample) {
      const label = new Date(sample.timestamp).toLocaleTimeString("en-US", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      this.timestamps.push(label);
      this.uploadData.push(sample.upBps);
      this.downloadData.push(sample.downBps);
      while (this.timestamps.length > MAX_DATA_POINTS) {
        this.timestamps.shift();
        this.uploadData.shift();
        this.downloadData.shift();
      }
      this.updateStats(sample);
      this.draw();
    }

    updateStats(sample) {
      document.getElementById("uploadSpeed").textContent = this.formatBps(sample.upBps);
      document.getElementById("downloadSpeed").textContent = this.formatBps(sample.downBps);
    }

    setupMessageListener() {
      window.addEventListener("message", (event) => {
        const message = event.data;
        switch (message.type) {
          case "update":
            this.updateData(message.data);
            break;
          case "history":
            this.timestamps = [];
            this.uploadData = [];
            this.downloadData = [];
            (message.data || []).forEach((sample) => this.updateData(sample));
            break;
        }
      });
    }

    onMove(event) {
      const rect = this.canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (
        this.timestamps.length === 0 ||
        x < this.plot.left ||
        x > this.plot.left + this.plot.width ||
        y < this.plot.top ||
        y > this.plot.top + this.plot.height
      ) {
        this.hoverIndex = -1;
        this.draw();
        return;
      }
      const t = this.timestamps.length === 1 ? 0 : (x - this.plot.left) / this.plot.width;
      this.hoverIndex = Math.round(t * (this.timestamps.length - 1));
      this.draw();
    }

    theme() {
      const styles = getComputedStyle(document.body);
      return {
        fg: styles.getPropertyValue("--vscode-editor-foreground").trim() || "#cccccc",
        muted: styles.getPropertyValue("--vscode-descriptionForeground").trim() || "#888",
        grid: styles.getPropertyValue("--vscode-panel-border").trim() || "#2d2d30",
        font: styles.getPropertyValue("--vscode-font-family").trim() || "sans-serif",
      };
    }

    draw() {
      const parent = this.canvas.parentElement;
      const dpr = window.devicePixelRatio || 1;
      const width = Math.max(parent.clientWidth, 100);
      const height = Math.max(parent.clientHeight, 180);
      this.canvas.width = Math.floor(width * dpr);
      this.canvas.height = Math.floor(height * dpr);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const ctx = this.ctx;
      const theme = this.theme();
      ctx.clearRect(0, 0, width, height);
      this.drawLegend(ctx, theme, width);

      const pad = { left: 78, right: 16, top: 36, bottom: 36 };
      this.plot = {
        left: pad.left,
        top: pad.top,
        width: width - pad.left - pad.right,
        height: height - pad.top - pad.bottom,
      };

      const maxValue = Math.max(0, ...this.uploadData, ...this.downloadData);
      const yMax = niceMax(maxValue);
      this.drawGrid(ctx, theme, yMax);
      this.drawSeries(ctx, this.downloadData, DOWN_COLOR, "rgba(33, 150, 243, 0.12)", yMax);
      this.drawSeries(ctx, this.uploadData, UP_COLOR, "rgba(76, 175, 80, 0.12)", yMax);
      this.drawHover(ctx, theme, yMax);
    }

    drawLegend(ctx, theme, width) {
      const items = [
        { label: "Upload", color: UP_COLOR },
        { label: "Download", color: DOWN_COLOR },
      ];
      ctx.font = `12px ${theme.font}`;
      const box = 12;
      const gap = 18;
      let total = 0;
      const widths = items.map((item) => {
        const w = box + 8 + ctx.measureText(item.label).width;
        total += w;
        return w;
      });
      total += gap * (items.length - 1);
      let x = (width - total) / 2;
      const y = 8;
      items.forEach((item, i) => {
        ctx.fillStyle = item.color;
        ctx.fillRect(x, y, box, box);
        ctx.strokeStyle = item.color;
        ctx.strokeRect(x, y, box, box);
        ctx.fillStyle = theme.fg;
        ctx.textBaseline = "middle";
        ctx.fillText(item.label, x + box + 8, y + box / 2);
        x += widths[i] + gap;
      });
    }

    drawGrid(ctx, theme, yMax) {
      const { left, top, width, height } = this.plot;
      const ticks = 8;
      ctx.font = `11px ${theme.font}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let i = 0; i <= ticks; i++) {
        const y = top + (height * i) / ticks;
        const value = yMax * (1 - i / ticks);
        ctx.strokeStyle = theme.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + width, y);
        ctx.stroke();
        ctx.fillStyle = theme.muted;
        ctx.fillText(this.formatBps(value), left - 8, y);
      }

      const count = this.timestamps.length;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const xTicks = Math.min(6, count);
      if (xTicks > 0) {
        for (let i = 0; i < xTicks; i++) {
          const idx = xTicks === 1 ? 0 : Math.round((i * (count - 1)) / (xTicks - 1));
          const x = count === 1 ? left : left + (idx / (count - 1)) * width;
          ctx.fillStyle = theme.muted;
          ctx.fillText(this.axisTime(this.timestamps[idx]), x, top + height + 8);
        }
      }
    }

    drawSeries(ctx, data, stroke, fill, yMax) {
      if (data.length === 0 || yMax <= 0) {
        return;
      }
      const { left, top, width, height } = this.plot;
      const points = data.map((value, index) => ({
        x: data.length === 1 ? left : left + (index / (data.length - 1)) * width,
        y: top + height - (value / yMax) * height,
      }));

      const drawCurve = () => {
        points.forEach((p, index) => {
          if (index === 0) {
            ctx.moveTo(p.x, p.y);
          } else {
            const prev = points[index - 1];
            const midX = (prev.x + p.x) / 2;
            ctx.bezierCurveTo(midX, prev.y, midX, p.y, p.x, p.y);
          }
        });
      };

      ctx.beginPath();
      drawCurve();
      ctx.lineTo(points[points.length - 1].x, top + height);
      ctx.lineTo(points[0].x, top + height);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.beginPath();
      drawCurve();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = stroke;
      points.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    drawHover(ctx, theme, yMax) {
      if (this.hoverIndex < 0 || this.hoverIndex >= this.timestamps.length) {
        return;
      }
      const { left, top, width, height } = this.plot;
      const idx = this.hoverIndex;
      const x =
        this.timestamps.length === 1 ? left : left + (idx / (this.timestamps.length - 1)) * width;
      ctx.strokeStyle = theme.grid;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + height);
      ctx.stroke();
      ctx.setLineDash([]);

      const lines = [
        this.timestamps[idx],
        `Upload: ${this.formatBps(this.uploadData[idx] || 0)}`,
        `Download: ${this.formatBps(this.downloadData[idx] || 0)}`,
      ];
      ctx.font = `12px ${theme.font}`;
      const padding = 10;
      const lineHeight = 16;
      const boxW = Math.max(...lines.map((line) => ctx.measureText(line).width)) + padding * 2;
      const boxH = lines.length * lineHeight + padding * 2;
      let boxX = x + 12;
      let boxY = top + 12;
      if (boxX + boxW > left + width) {
        boxX = x - boxW - 12;
      }
      ctx.fillStyle = "rgba(20, 20, 20, 0.92)";
      roundRect(ctx, boxX, boxY, boxW, boxH, 6);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(lines[0], boxX + padding, boxY + padding);
      ctx.fillStyle = UP_COLOR;
      ctx.fillText(lines[1], boxX + padding, boxY + padding + lineHeight);
      ctx.fillStyle = DOWN_COLOR;
      ctx.fillText(lines[2], boxX + padding, boxY + padding + lineHeight * 2);
      void yMax;
    }
  }

  function niceMax(value) {
    if (!Number.isFinite(value) || value <= 0) {
      return 1024;
    }
    const padded = value * 1.1;
    const exp = Math.floor(Math.log10(padded));
    const f = padded / Math.pow(10, exp);
    const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return nice * Math.pow(10, exp);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => new TrafficGraph());
  } else {
    new TrafficGraph();
  }

  vscode.postMessage({ type: "ready" });
})();
