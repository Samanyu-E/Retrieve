// Opt-in deployment check: only synthetic samples; credentials stay server-side.
// Leave unset for ordinary builds, especially CI and unconfigured deployments.
if (process.env.RETRIEVE_AI_SAMPLE_CHECK === '1') {
  console.log('Running live Workers AI checks on synthetic edge cases and three existing demo sources.');
  await import('./check-ai-samples.mjs');
} else if(process.env.RETRIEVE_AI_SAMPLE_CHECK==='general'){
  await import('./check-general-ai-samples.mjs');
} else {
  console.log('Live Workers AI checks not requested; private-document AI activation remains separate.');
}
