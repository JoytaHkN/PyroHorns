/** Las órdenes que trae un proyecto (los «scripts» de su package.json), para lanzarlas desde el panel. Puro. */
export function scriptsOf(packageJson: string): { name: string; command: string }[] {
  try {
    const scripts = (JSON.parse(packageJson) as { scripts?: Record<string, unknown> }).scripts ?? {};
    return Object.entries(scripts)
      .filter(([name, command]) => typeof command === 'string' && /^[\w:.-]+$/.test(name))
      .map(([name, command]) => ({ name, command: command as string }));
  } catch {
    return [];
  }
}
