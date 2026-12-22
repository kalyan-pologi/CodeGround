// UI-aligned content ownership. Static note files remain in the existing library
// until their loaders are migrated to feature imports.
export const featureCatalog = {
  home: {
    'getting-started': ['home', 'intro'],
    'project-writeups': ['proj-reidyai', 'proj-citibank', 'proj-accenture'],
    'project-stories': ['behavioral-stories', 'behavioral-index']
  },
  backend: {
    'java-spring': ['java-topics', 'spring-topics', 'solid-patterns'],
    tooling: ['git-commands', 'junit-concepts', 'mongodb'],
    sql: ['mysql-write-lifecycle']
  },
  devops: {
    commands: ['devops-daily', 'devops-useful'],
    infrastructure: ['docker', 'kubernetes', 'minikube'],
    cloud: ['aws', 'azure']
  },
  aws: ['iam', 'ec2', 's3', 'rds', 'secrets-manager', 'ecr', 'ecs', 'lambda', 'cloudwatch'],
  web: {
    fundamentals: ['html', 'css', 'javascript', 'typescript', 'frontend-quickref'],
    frameworks: ['react', 'react-interview-questions', 'redux', 'angular']
  }
};

export const unchangedLibraryFeatures = ['sd', 'genai'];
