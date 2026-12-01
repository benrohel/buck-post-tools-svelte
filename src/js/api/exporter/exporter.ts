import { fs, path } from '@/lib/cep/node';
import { evalES } from '@/lib/utils/bolt';
import { logModule } from '@/lib/logger';
import { format } from 'path';

const log = logModule('exporter');
export interface CompRenderData {
  compName: string;
  nodeId: number;
  projectName: string;
  projectVersion: string;
  /** Premiere only: sequence the shot belongs to ({sequence} token) */
  sequenceName?: string;
  /** Premiere only: name of the video track the clip sits on ({track} token) */
  trackName?: string;
}

/** A selected timeline clip in Premiere (see getSelectedShotsForRender in ppro.ts) */
export interface ShotRenderData extends Omit<CompRenderData, 'nodeId'> {
  nodeId: string;
  clipName: string;
  sequenceName: string;
  trackName: string;
  sequenceNodeId: string;
  startSeconds: number;
  endSeconds: number;
  /** Source media of the clip, used when exporting with handles */
  sourceNodeId: string;
  sourceInSeconds: number;
  sourceOutSeconds: number;
  /** Duration of one frame of the source media, in seconds */
  sourceFrameDuration: number;
}

interface IRenderWithTokensOptions {
  compId: number;
  filepath: string;
  presetName: string;
}

export interface PathItem {
  id: string;
  type: 'folder' | 'file';
  path: string;
  name: string;
  isEditing?: boolean;
  outputModule?: string;
  /** Premiere only: frames added before and after the shot, taken from the source media */
  handles?: number;
  children?: PathItem[];
  expanded?: boolean;
  parentId?: string | null;
  metadata?: {
    isSequence?: boolean;
    frameRange?: [number, number];
    frameCount?: number;
    frames?: number[];
    pattern?: string;
    files?: string[];
    [key: string]: any;
  };
}

export interface Exporter {
  name: string;
  previewPath: string;
  path: PathItem[];
  relativePath: boolean;
  description?: string;
  rootFolder?: string;
  latestVersion?: number;
}
export const buildRenderPath = (
  compData: CompRenderData,
  appId: string,
  rootFolder: string,
  previewString: string,
  selectedTask: string,
  version: number,

) => {

  log.debug("buildRenderPath", { compData, appId, rootFolder, previewString, selectedTask, version });

  let projectVersionString = compData.projectVersion
    ? 'v' + compData.projectVersion.padStart(3, '0')
    : 'v001';

  let dataString = previewString;
  let frameString = previewString.match(/#{1,}/g);
  let numberOfFrames = frameString ? frameString[0].length : 4;

  switch (appId) {
    case 'AEFT':
      dataString = previewString
        .replace(/{projectName}/g, compData.projectName)
        .replace(/{projectVersion}/g, projectVersionString)
        .replace(/{projectName}/g, compData.projectName.replace(/_ \d+/, ''))
        .replace(/{sequence}/g, 'sequence')
        .replace(/{shot}/g, compData.compName)
        .replace(/{shot}/g, compData.compName)
        .replace(/{task}/g, selectedTask ?? '')
        .replace(/{version}/g, `v${version.toString().padStart(3, '0')}`)
        .replace(/{app}/, 'ae')
        .replace(/#{1,}/g, '')
        .replace(/\.{ext}/g, '');
      break;
    case 'PPRO':
      dataString = previewString
        .replace(/{projectName}/g, compData.projectName.replace(/_ \d+/, ''))
        .replace(/{sequence}/g, compData.sequenceName ?? 'sequence')
        .replace(/{track}/g, compData.trackName ?? 'track')
        .replace(/{shot}/g, compData.compName)
        .replace(/{task}/g, selectedTask ?? '')
        .replace(/{app}/, 'ppro')
        .replace(/{projectVersion}/g, projectVersionString)
        .replace(/{version}/g, `v${version.toString().padStart(3, '0')}`)
        // Media Encoder adds frame numbers and the extension itself
        .replace(/#{1,}/g, '')
        .replace(/\.{ext}/g, '');
      break;
  }


  if (dataString.includes(rootFolder)) {
    return dataString;
  }
  return path.join(rootFolder, dataString);
  // return dataString;
};

export interface IAddToRenderQueueOptions {
  rootFolder: string;
  outputModules: { outputModuleName: string; outputModuleFilePath: string }[];
  appId: string;
  version?: number;
  selectedTask?: string;
}
export const addToRenderQueue = async (
  comp: CompRenderData,
  options: IAddToRenderQueueOptions
) => {
  // Build the render paths for each output module
  log.debug('Adding composition to render queue', {
    compName: comp.compName,
    outputModuleCount: options.outputModules.length
  }, { comp, options });

  const outputOptions = options.outputModules.map((outputModule) => {
    const renderPath = buildRenderPath(
      comp,
      options.appId,
      options.rootFolder,
      outputModule.outputModuleFilePath,
      options.selectedTask ?? '',
      options.version ?? 1
    );
    return {
      outputModuleName: outputModule.outputModuleName,
      outputModuleFilePath: renderPath,
    };
  });

  // Create the output folders
  outputOptions.forEach((outputOption) => {
    const dirFolder = path.dirname(outputOption.outputModuleFilePath);
    log.debug('Creating output folder', { dirFolder });
    try {
      fs.existsSync(dirFolder) || fs.mkdirSync(dirFolder, { recursive: true });
    } catch (error) {
      log.error('Failed to create output folder', error as Error);
    }
  });

  const renderOptions = {
    compId: comp.nodeId,
    outputModules: outputOptions,
  };

  await evalES(`addToRenderQueue(${JSON.stringify(renderOptions)})`, false);
};

export const addCompsToRenderQueue = async (
  options: IAddToRenderQueueOptions
) => {
  const comps = JSON.parse(await evalES('getSelectedCompsForRender()'))
    .comps as CompRenderData[];

  comps.forEach((comp: CompRenderData) => {
    addToRenderQueue(comp, options);
  });
};

export interface IAddShotsToAMEQueueOptions {
  rootFolder: string;
  /** One entry per file node of the path template */
  outputs: { presetPath: string; outputFilePath: string; handles?: number }[];
  version?: number;
  selectedTask?: string;
  startBatch?: boolean;
}

/**
 * Premiere counterpart of addToRenderQueue: queues every shot once per file
 * node of the path template in Media Encoder, using that node's AME preset.
 */
export const addShotsToAMEQueue = async (
  shots: ShotRenderData[],
  options: IAddShotsToAMEQueueOptions,
): Promise<{ queued: number; failed: number }> => {
  const total = { queued: 0, failed: 0 };

  // Shots are encoded per sequence, the host moves that sequence's in/out points
  const shotsBySequence = new Map<string, ShotRenderData[]>();
  for (const shot of shots) {
    const list = shotsBySequence.get(shot.sequenceNodeId) ?? [];
    list.push(shot);
    shotsBySequence.set(shot.sequenceNodeId, list);
  }

  for (const [sequenceNodeId, sequenceShots] of shotsBySequence) {
    const jobs = sequenceShots.flatMap((shot) =>
      options.outputs.map((output) => ({
        startSeconds: shot.startSeconds,
        endSeconds: shot.endSeconds,
        // With handles the clip's source media is encoded instead of the
        // timeline range, N source frames before and after the clip
        source:
          output.handles && output.handles > 0 && shot.sourceNodeId
            ? {
                projectItemNodeId: shot.sourceNodeId,
                inSeconds: Math.max(
                  0,
                  shot.sourceInSeconds - output.handles * shot.sourceFrameDuration,
                ),
                outSeconds:
                  shot.sourceOutSeconds + output.handles * shot.sourceFrameDuration,
              }
            : undefined,
        presetPath: output.presetPath,
        outputPath: buildRenderPath(
          { ...shot, nodeId: 0 },
          'PPRO',
          options.rootFolder,
          output.outputFilePath,
          options.selectedTask ?? '',
          options.version ?? 1,
        ),
      })),
    );

    jobs.forEach((job) => {
      const dirFolder = path.dirname(job.outputPath);
      try {
        fs.existsSync(dirFolder) || fs.mkdirSync(dirFolder, { recursive: true });
      } catch (error) {
        log.error('Failed to create output folder', error as Error, { dirFolder });
      }
    });

    log.debug('Queueing shots in Media Encoder', { sequenceNodeId, jobCount: jobs.length }, jobs);
    const result = JSON.parse(
      await evalES(
        `encodeShotsWithAME(${JSON.stringify({
          sequenceNodeId,
          jobs,
          startBatch: options.startBatch ?? false,
        })})`,
        false,
      ),
    ) as { queued: number; failed: number };
    total.queued += result.queued;
    total.failed += result.failed;
  }

  return total;
};
