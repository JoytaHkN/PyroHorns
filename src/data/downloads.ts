/**
 * De dónde se descarga cada modelo (P44, pedido el 2026-11-29). La app no distribuye nada: el teléfono baja el archivo de
 * Hugging Face y comprueba su huella (S12-B: si no coincide, se usa con la marca «No verificado»). Licencias en PLAN.md, P44.
 * La versión normal de Nemotron 3.5 Bolt no se incluye: su repositorio no declara licencia (opción elegida: B).
 */
export interface Download {
  repo: string;
  /** Ruta dentro del repositorio, si no es solo el nombre del archivo del modelo. */
  path?: string;
  sha256: string;
}

export const DOWNLOADS: Record<string, Download> = {
  'granite-embed': { repo: 'lmstudio-community/granite-embedding-278m-multilingual-GGUF', sha256: '48985001cb8a2e05539e0c7b52064efbcae732ff08fd1fe391534d30cbd8d942' },
  'realistic-vision6': { repo: 'second-state/Realistic_Vision_V6.0_B1-GGUF', sha256: '04b3a83ff7511dca57e4733d7093f3f5eefd6dc88b1b44ed97279119ccecfa26' },
  'animemix-lcm': { repo: 'Lykon/AAM_AnyLora_AnimeMix-LCM', sha256: '997ea7c1d2341431f3fbe7dd31f3edb9dd3a5ebe90f13ebeaa39734a11ce60e9' },
  'sdxs-512': { repo: 'concedo/sdxs-512-tinySDdistilled-GGUF', sha256: '409ab23582ee074c6b9d5395784fc0741b0599fb9d138686c69087c71678eb6a' },
  'dreamshaper8-lcm': { repo: 'stduhpf/dreamshaper-8LCM-im-GGUF-sdcpp', sha256: '393727e29b3ee0611a2baae1233519bcd22e1a9aa3f20cd93222c4ff0baf8cca' },
  'taesd-sd15': { repo: 'madebyollin/taesd', path: 'diffusion_pytorch_model.safetensors', sha256: 'db169d69145ec4ff064e49d99c95fa05d3eb04ee453de35824a6d0f325513549' },
  'lfm3-1.7b': { repo: 'bartowski/LFM3-1.7B-GGUF', sha256: 'ecc02a0720a349ef4b4069eff58fa679640eaeae7d381d3aee120fc2e018d8ce' },
  'qwen3-1.7b': { repo: 'lmstudio-community/Qwen3-1.7B-GGUF', sha256: 'e0801cbda7e2f3fd00bea4d73b53b422b14b13aa130e778f6414b6b641920b7e' },
  'cybersecqwen-4b': { repo: 'mradermacher/CyberSecQwen-4B-GGUF', sha256: 'ac6c98de9919a6891f966f87de6f6b50f7822235bf9c3ab8401ca6a897d02ecc' },
  'phi-3.5-mini': { repo: 'bartowski/Phi-3.5-mini-instruct-GGUF', sha256: 'e4165e3a71af97f1b4820da61079826d8752a2088e313af0c7d346796c38eff5' },
  'nemotron-bolt-uncensored': {
    repo: 'AtomicChat/NVIDIA-Nemotron-3.5-Bolt-E4B-Uncensored-GGUF',
    path: 'NVIDIA-Nemotron-3.5-Bolt-E4B-Uncensored-AD-Q4_K_M/NVIDIA-Nemotron-3.5-Bolt-E4B-Uncensored-AD-Q4_K_M-00001-of-00001.gguf',
    sha256: '6f31c73b2fcac7464045f99a42dad707fe999e3691ca205fe4875358d14f0779',
  },
  'llama-nemotron-8b': { repo: 'unsloth/Llama-3.1-Nemotron-Nano-8B-v1-GGUF', sha256: '3fc180a9b0310146a86d1a0ac79e0fa7b932fbe5ad697b0aaf73f931f38eac3c' },
  'llama-nemotron-8b-nv': { repo: 'JaHyoun/Llama-3.1-Nemotron-Nano-8B-v1-Q4_K_M-GGUF', path: 'llama-3.1-nemotron-nano-8b-v1-q4_k_m.gguf', sha256: 'a8aa180df7ac451646491513284e2a2b7e9322f57589c4c1436f984a59a7d06f' },
  'dory-4b': { repo: 'cloudnathan5/Dory1.0-4B-GGUF', path: 'experimental/Dory1.0-4B-Q4_K_M-noimat.gguf', sha256: '0c79acf8b22cc7040bf0f49436ffa98b0e5da2f041e7fd7e971b65d435f2867a' },
  'minicpm-v-1b': { repo: 'AtomicChat/MiniCPM-V-4.7-1B-GGUF', sha256: 'f6f0f2b7f97f0a1f9886e5bf077682ef047f72c407d03e071b2ffd0cb9b6831a' },
  'minicpm-v-1b-q5': { repo: 'AtomicChat/MiniCPM-V-4.7-1B-GGUF', sha256: 'efd05c9d8ef223fcd1150eee3c3165b86f5e50b631dbb8a9d748299ca3d876b6' },
  'cosmos3-nano-vlm': { repo: 'Hob-forge/Cosmos3-Nano-GGUF', sha256: 'c72983cbef2d19f9831c813a6cf748f742c7b8cea6329da8ec10ca39a71aeb10' },
  'nemotron-nano-4b': { repo: 'nvidia/NVIDIA-Nemotron-3-Nano-4B-GGUF', sha256: 'be5d9a656a51922f24f1f09a759cebb694e1f5d9728bf0ef9f8c972c5a0b5ef2' },
  'qwen3-vl-4b-oficial': { repo: 'Qwen/Qwen3-VL-4B-Instruct-GGUF', sha256: '66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a' },
  'minicpm-v-1b-oficial': { repo: 'openbmb/MiniCPM-V-4.7-1B-gguf', sha256: 'f18f594747e5317ab490cff9c06339c9cfb89acbe2f02ebc48a4e167bc23576d' },
  'lfm3-1.7b-libre': { repo: 'AtomicChat/LFM3-1.7B-Uncensored-GGUF', sha256: 'b22df65673b54ed326f18f74826d76f3b65dadc237ffd6306cd52be04544827d' },
  'qwen3-1.7b-libre': { repo: 'mradermacher/Qwen3-1.7B-abliterated-GGUF', sha256: '6fb5977ef935e2a54c0bd5ec45e841d5ba4256b2223c25b4f707553abac8f448' },
  'phi-3.5-mini-libre': { repo: 'mradermacher/Phi-3.5-mini-instruct_Uncensored-i1-GGUF', sha256: 'b52e15a75acf0505e96f3503b7e85dd0d78c77d2b835d219e47c02112822fa2e' },
  'llama-nemotron-8b-libre': { repo: 'mradermacher/Llama-3.1-Nemotron-Nano-8B-v1-abliterated-Uncensored-Toxic-DPO-GGUF', sha256: '0117aa6def614c57343485c22f5657b922547bfbc18619813cb0a203ecf17b29' },
  'nemotron-nano-4b-libre': { repo: 'HauhauCS/Nemotron3-Nano-4B-Uncensored-HauhauCS-Aggressive', sha256: 'a7ef3fb12b7d5b7589b169cf0699d529c318a5b2e2fb9712d0a3818e528e83f2' },
  'qwen3-vl-4b-oficial-libre': { repo: 'mradermacher/Qwen3-VL-4B-Instruct-c_abliterated-v2-GGUF', sha256: 'ff9f3187189cb8ce385785c84da8843aa6cd1b3b308bc330716166354dc8f990' },
  'minicpm-v-1b-oficial-libre': { repo: 'webmp3/Sakura-MiniCPM-V-4.7-1B-Uncensored-GGUF', sha256: '40261e6cf756d964105c8a401c555820b25cb7c6196675bb76795585ca441a45' },
};

export const downloadUrl = (d: Download, file: string) => `https://huggingface.co/${d.repo}/resolve/main/${d.path ?? file}`;
