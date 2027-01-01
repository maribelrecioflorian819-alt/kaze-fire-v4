type Token = { kind: "number" | "name" | "operator"; value: string };

const constants: Record<string, number> = { pi: Math.PI, e: Math.E };
const functions: Record<string, (...values: number[]) => number> = {
  abs: Math.abs,
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log10,
  ln: Math.log,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  min: Math.min,
  max: Math.max,
};

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /\s*([0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e([+-]?\d+))?|\s*([a-zA-Z]+)|\s*([()+\-*/%^,])/gy;
  let position = 0;
  while (position < source.length) {
    pattern.lastIndex = position;
    const match = pattern.exec(source);
    if (!match) throw new Error(`Símbolo no permitido cerca de «${source.slice(position, position + 12)}».`);
    position = pattern.lastIndex;
    if (match[1]) tokens.push({ kind: "number", value: `${match[1]}${match[2] ? `e${match[2]}` : ""}` });
    else if (match[3]) tokens.push({ kind: "name", value: match[3].toLowerCase() });
    else if (match[4]) tokens.push({ kind: "operator", value: match[4] });
  }
  return tokens;
}

export function calculate(source: string) {
  if (!source.trim() || source.length > 250) {
    throw new Error("La expresión debe tener entre 1 y 250 caracteres.");
  }
  const tokens = tokenize(source);
  let index = 0;
  const peek = () => tokens[index];
  const take = () => tokens[index++];

  function primary(): number {
    const token = take();
    if (!token) throw new Error("Falta un valor.");
    if (token.value === "+" || token.value === "-") {
      const value = expression(4);
      return token.value === "-" ? -value : value;
    }
    if (token.value === "(") {
      const value = expression(0);
      if (take()?.value !== ")") throw new Error("Falta un paréntesis de cierre.");
      return value;
    }
    if (token.kind === "number") return Number(token.value);
    if (token.kind === "name") {
      if (peek()?.value === "(") {
        take();
        const args: number[] = [];
        if (peek()?.value !== ")") {
          do {
            args.push(expression(0));
            if (peek()?.value !== ",") break;
            take();
          } while (true);
        }
        if (take()?.value !== ")") throw new Error("Falta un paréntesis de cierre.");
        const fn = functions[token.value];
        if (!fn) throw new Error(`Función desconocida: ${token.value}.`);
        return fn(...args);
      }
      if (token.value in constants) return constants[token.value];
      throw new Error(`Nombre desconocido: ${token.value}.`);
    }
    throw new Error("Se esperaba un número o una función.");
  }

  function expression(minimumPrecedence: number): number {
    let left = primary();
    while (peek()?.kind === "operator") {
      const operator = peek()!.value;
      const precedence = operator === "+" || operator === "-" ? 1 : operator === "*" || operator === "/" || operator === "%" ? 2 : operator === "^" ? 3 : -1;
      if (precedence < minimumPrecedence) break;
      take();
      const right = expression(precedence + (operator === "^" ? 0 : 1));
      switch (operator) {
        case "+": left += right; break;
        case "-": left -= right; break;
        case "*": left *= right; break;
        case "/":
          if (right === 0) throw new Error("No se puede dividir entre cero.");
          left /= right;
          break;
        case "%":
          if (right === 0) throw new Error("No se puede calcular módulo cero.");
          left %= right;
          break;
        case "^": left **= right; break;
      }
    }
    return left;
  }

  const value = expression(0);
  if (index !== tokens.length) throw new Error(`Token inesperado: ${tokens[index].value}.`);
  if (!Number.isFinite(value)) throw new Error("El resultado no es un número finito.");
  return value;
}
