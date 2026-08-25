import { useEffect, useRef } from "react";
import "./App.css";

const vertexShader = `
  attribute vec2 position;

  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const fragmentShader = `
  precision highp float;

  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec2 u_mouse;

  // Creates subtle grain/noise.
  float hash(vec2 p) {
    return fract(
      sin(dot(p, vec2(127.1, 311.7))) * 43758.5453
    );
  }

  void main() {

    // Convert each screen pixel into 0-1 coordinates.
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;

    // Move the coordinate system to the center.
    vec2 p = uv - 0.5;

    // Correct the effect for different screen sizes.
    p.x *= u_resolution.x / u_resolution.y;

    // Read the mouse position.
    vec2 mouse = u_mouse / u_resolution;

    vec2 mouseOffset = mouse - 0.5;

    // Gently move the aurora toward the cursor.
    p.x += mouseOffset.x * 0.18;
    p.y += mouseOffset.y * 0.08;

    // Slow animation speed.
    float t = u_time * 0.18;

    // Main flowing wave.
    float wave1 = sin(
      p.x * 3.2 +
      sin(p.y * 2.5 + t) * 1.5 +
      t
    );

    // Secondary wave adds detail.
    float wave2 = sin(
      p.x * 6.0 -
      p.y * 4.0 +
      t * 1.4
    );

    // Combine both waves.
    float aurora =
      wave1 * 0.65 +
      wave2 * 0.25;

    // Turn the waves into a soft glow.
    float glow = smoothstep(
      -0.35,
      0.65,
      aurora
    );

    // My custom portfolio color palette.
    vec3 navy = vec3(
      0.008,
      0.012,
      0.045
    );

    vec3 purple = vec3(
      0.28,
      0.06,
      0.50
    );

    vec3 cyan = vec3(
      0.02,
      0.45,
      0.58
    );

    // Mix navy and purple.
    vec3 color = mix(
      navy,
      purple,
      glow * 0.65
    );

    // Add cyan highlights.
    color = mix(
      color,
      cyan,
      glow * 0.30
    );

    // Very subtle light behind the hero text.
    float spotlight =
      1.0 -
      smoothstep(
        0.05,
        0.75,
        length(p)
      );

    color += spotlight * 0.025;

    // Darken the edges to improve text contrast.
    float vignette =
      1.0 -
      smoothstep(
        0.25,
        0.95,
        length(p)
      );

    color *= 0.55 + vignette * 0.45;

    // Add a very subtle grain layer.
    float grain =
      hash(gl_FragCoord.xy + u_time) - 0.5;

    color += grain * 0.018;

    gl_FragColor = vec4(
      color,
      1.0
    );
  }
`;

function App() {
  const canvasRef =
    useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) return;

    const gl = canvas.getContext("webgl");

    if (!gl) {
      console.error(
        "WebGL is not supported."
      );
      return;
    }

    // Respect users who prefer reduced motion.
    const reducedMotion =
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

    const createShader = (
      type: number,
      source: string
    ) => {
      const shader =
        gl.createShader(type);

      if (!shader) return null;

      gl.shaderSource(
        shader,
        source
      );

      gl.compileShader(shader);

      if (
        !gl.getShaderParameter(
          shader,
          gl.COMPILE_STATUS
        )
      ) {
        console.error(
          gl.getShaderInfoLog(shader)
        );

        return null;
      }

      return shader;
    };

    const vertex = createShader(
      gl.VERTEX_SHADER,
      vertexShader
    );

    const fragment = createShader(
      gl.FRAGMENT_SHADER,
      fragmentShader
    );

    if (!vertex || !fragment) return;

    const program =
      gl.createProgram();

    if (!program) return;

    gl.attachShader(
      program,
      vertex
    );

    gl.attachShader(
      program,
      fragment
    );

    gl.linkProgram(program);

    if (
      !gl.getProgramParameter(
        program,
        gl.LINK_STATUS
      )
    ) {
      console.error(
        gl.getProgramInfoLog(program)
      );

      return;
    }

    gl.useProgram(program);

    const positionLocation =
      gl.getAttribLocation(
        program,
        "position"
      );

    const buffer =
      gl.createBuffer();

    gl.bindBuffer(
      gl.ARRAY_BUFFER,
      buffer
    );

    // Two triangles create a fullscreen rectangle.
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -1, -1,
         1, -1,
        -1,  1,

        -1,  1,
         1, -1,
         1,  1,
      ]),
      gl.STATIC_DRAW
    );

    gl.enableVertexAttribArray(
      positionLocation
    );

    gl.vertexAttribPointer(
      positionLocation,
      2,
      gl.FLOAT,
      false,
      0,
      0
    );

    // Connect JavaScript values to GLSL uniforms.
    const timeLocation =
      gl.getUniformLocation(
        program,
        "u_time"
      );

    const resolutionLocation =
      gl.getUniformLocation(
        program,
        "u_resolution"
      );

    const mouseLocation =
      gl.getUniformLocation(
        program,
        "u_mouse"
      );

    let animationId = 0;

    let startTime =
      performance.now();

    let mouseX =
      window.innerWidth / 2;

    let mouseY =
      window.innerHeight / 2;

    // Resize canvas while capping DPR at 2.
    const resize = () => {
      const dpr =
        Math.min(
          window.devicePixelRatio || 1,
          2
        );

      canvas.width =
        window.innerWidth * dpr;

      canvas.height =
        window.innerHeight * dpr;

      canvas.style.width =
        `${window.innerWidth}px`;

      canvas.style.height =
        `${window.innerHeight}px`;

      gl.viewport(
        0,
        0,
        canvas.width,
        canvas.height
      );
    };

    // Track mouse position.
    const handleMouse = (
      event: MouseEvent
    ) => {
      mouseX =
        event.clientX;

      mouseY =
        window.innerHeight -
        event.clientY;
    };

    // Render one frame.
    const render = (
      now: number
    ) => {
      const elapsed =
        (now - startTime) / 1000;

      // Freeze time for reduced-motion users.
      gl.uniform1f(
        timeLocation,
        reducedMotion
          ? 0
          : elapsed
      );

      gl.uniform2f(
        resolutionLocation,
        canvas.width,
        canvas.height
      );

      gl.uniform2f(
        mouseLocation,
        mouseX,
        mouseY
      );

      gl.drawArrays(
        gl.TRIANGLES,
        0,
        6
      );

      // Continue animation only when motion is allowed.
      if (!reducedMotion) {
        animationId =
          requestAnimationFrame(
            render
          );
      }
    };

    // Pause animation when browser tab is hidden.
    const handleVisibility = () => {
      if (
        document.hidden ||
        reducedMotion
      ) {
        cancelAnimationFrame(
          animationId
        );
      } else {
        startTime =
          performance.now();

        animationId =
          requestAnimationFrame(
            render
          );
      }
    };

    resize();

    window.addEventListener(
      "resize",
      resize
    );

    window.addEventListener(
      "mousemove",
      handleMouse
    );

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    // Reduced-motion users get one static frame.
    if (reducedMotion) {
      render(0);
    } else {
      animationId =
        requestAnimationFrame(
          render
        );
    }

    // Clean everything when component unmounts.
    return () => {
      cancelAnimationFrame(
        animationId
      );

      window.removeEventListener(
        "resize",
        resize
      );

      window.removeEventListener(
        "mousemove",
        handleMouse
      );

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );
    };
  }, []);

  return (
    <main className="hero">

      <canvas
        ref={canvasRef}
        className="shader-canvas"
      />

      <div className="hero-content">

        <p className="eyebrow">
          CREATIVE DEVELOPER
        </p>

        <h1>
          Sahil
          <span>Bansal</span>
        </h1>

        <p className="description">
          Building thoughtful digital
          experiences with code,
          design and AI.
        </p>

        <button>
          Explore my work
        </button>

      </div>

    </main>
  );
}

export default App;