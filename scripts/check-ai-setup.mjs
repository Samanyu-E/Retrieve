// Opt-in deployment check: only synthetic samples; credentials stay server-side.
// Leave unset for ordinary builds, especially CI and unconfigured deployments.
if (process.env.RETRIEVE_AI_SAMPLE_CHECK === '1') {
  console.log('Running live Workers AI checks on three synthetic samples.');
  await import('./check-ai-samples.mjs');
} else {
  console.log('Live Workers AI checks not requested; private-document AI activation remains separate.');
}
