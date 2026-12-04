import { padLeft, padStart } from '../utils/utils';

import { getProjectFile, collectAllFilePaths, getProjectDir, selectFolder, appVersion } from './ppro-utils';
export { getProjectFile, collectAllFilePaths, getProjectDir, selectFolder, appVersion };
export { createSequencePerClip } from './create-sequences-per-clip';
declare var JSON: any;
declare const qe: undefined | any;

//// UTILS
const ensureDir = (filePath: string) => {
  var destFile = new File(filePath);
  var destFolder = destFile.parent;
  if (!destFolder.exists) destFolder.create();
};

const updateEventPanel = (message: string) => {
  app.setSDKEventMessage(message, 'info');
  //app.setSDKEventMessage('Here is a warning.', 'warning');
  //app.setSDKEventMessage('Here is an error.', 'error');  // Very annoying; use sparingly.
};

const getSep = () => {
  if (Folder.fs === 'Macintosh') {
    return '/';
  } else {
    return '\\';
  }
};

const findInArray = (element: any, array: any[]) => {
  for (var i = 0; i < array.length; i++) {
    if (array[i].match(element)) {
      return true;
    }
  }
  return false;
};

export const qeDomFunction = () => {
  if (typeof qe === 'undefined') {
    app.enableQE();
  }
  if (qe) {
    qe.name;
    qe.project.getVideoEffectByName('test');
  }
};
const timeDisplayToFrameRate = (td: number): number => {
  switch (td) {
    case 100:
      return 24;
    case 101:
      return 25;
    case 102:
      return 29.97;
    case 103:
      return 29.97;
    case 104:
      return 30;
    case 105:
      return 50;
    case 106:
      return 59.94;
    case 107:
      return 59.94;
    case 108:
      return 60;
    case 109:
      return 0;
    case 110:
      return 23.976;
    default:
      return 0;
  }
};

export const getItemMetadata = (nodeId: string) => {
  const item = getItemFromNodeId(app.project.rootItem, nodeId);
  return JSON.stringify({ metadata: item.getProjectMetadata() });
};

export const getItemColumnsMetadata = (nodeId: string) => {
  const item = getItemFromNodeId(app.project.rootItem, nodeId);
  return item.getProjectColumnsMetadata();
};

const getProjectItemFromPath = (filepath: string) => {
  const clips = app.project.rootItem.findItemsMatchingMediaPath(filepath);
  return JSON.stringify({ clips: clips });
};

const mediaExists = (mediaPath: string): boolean => {
  const item = getProjectItemFromPath(mediaPath);
  return item ? true : false;
};

export const getActiveSequence = () => {
  const seq = app.project.activeSequence;
  if (seq) {
    var seqTimeStart = new Time();
    seqTimeStart.ticks = seq.zeroPoint;
    var seqObject = {
      id: seq.projectItem.nodeId,
      name: seq.name,
      startTime: seqTimeStart.seconds,
      framerate: timeDisplayToFrameRate(seq.videoDisplayFormat),
    };
    return JSON.stringify(seqObject);
  }
};

const getSelectedClipsInTrack = (track: Track) => {
  var clips = track.clips;
  var selectedClips = [];
  var clips = track.clips;
  for (var clipIndex = 0; clipIndex < clips.numItems; clipIndex++) {
    var clip = clips[clipIndex];
    if (clip.isSelected()) {
      selectedClips.push(clip);
    }
  }
  return selectedClips;
};

const getProjectSelection = () => {
  var viewIDs = app.getProjectViewIDs();
  var viewSelection = app.getProjectViewSelection(viewIDs[0]); // sample code optimized for a single open project
  return viewSelection;
};

const getAlltracksSelectedClips = () => {
  var seq = app.project.activeSequence;
  var selectedClips = [];
  for (
    var trackIndex = 0;
    trackIndex < seq.videoTracks.numTracks;
    trackIndex++
  ) {
    var track = seq.videoTracks[trackIndex];
    var clips = getSelectedClipsInTrack(track);
    for (var clipIndex = 0; clipIndex < clips.length; clipIndex++) {
      var clip = clips[clipIndex];
      selectedClips.push(clip);
    }
  }
  return selectedClips;
};

const getSequenceFromNodeId = (id: string): Sequence | null => {
  const sequences = app.project.sequences;
  for (var s = 0; s < sequences.numSequences; s++) {
    if (sequences[s].projectItem.nodeId === id) {
      return sequences[s];
    }
  }
  return null;
};

export function getAllSequenceClips(seq?: Sequence) {
  try {
    if (!seq) {
      seq = app.project.activeSequence;
    }
    var selectedClips = [];
    var seqTimeStart = new Time();
    seqTimeStart.ticks = seq.zeroPoint;
    for (
      var trackIndex = 0;
      trackIndex < seq.videoTracks.numTracks;
      trackIndex++
    ) {
      var track = seq.videoTracks[trackIndex];
      var clips = track.clips;
      for (var clipIndex = 0; clipIndex < clips.numItems; clipIndex++) {
        var clip = {
          sequenceNodeId: seq.projectItem.nodeId,
          sequenceName: seq.projectItem.name,
          sequenceStart: seqTimeStart.seconds,
          sequenceFramerate: timeDisplayToFrameRate(seq.videoDisplayFormat),
          track: track.name.replace(' ', ''),
          trackIndex: trackIndex,
          timebase: seq.timebase,
          clip: clips[clipIndex],
          selected: clips[clipIndex].isSelected(),
        };
        selectedClips.push(clip);
      }
    }
    return selectedClips;
  } catch (e) {
    return [];
  }
}

export const getItemFromNodeId = (
  inBin: ProjectItem,
  withId: string
): ProjectItem => {
  var found = false;
  var foundItem: ProjectItem | null = null;
  function recursiveSearch(bin: ProjectItem, id: string) {
    var items = bin.children;
    for (var i = 0; i < items.numItems; i++) {
      if (items[i].nodeId === id) {
        foundItem = items[i];
        found = true;
        break;
      } else if (items[i].type === 2 && items[i].nodeId != id) {
        if (found) {
          break;
        }
        recursiveSearch(items[i], id);
      }
    }
  }
  recursiveSearch(inBin, withId);
  if (foundItem) {
    return foundItem;
  } else {
    return inBin;
  }
};

export const GetClipMarkers = (nodeId: string) => {
  const seq = getItemFromNodeId(app.project.rootItem, nodeId);
  try {
    const markers = seq.getMarkers();
    let listMarkers = [];
    var marker = markers.getFirstMarker();
    var count = markers.numMarkers;
    let currentMarker = markers.getFirstMarker();

    var firstMarker = {
      name: currentMarker.name,
      start: currentMarker.start.seconds,
      end: currentMarker.end.seconds,
      comments: currentMarker.comments,
      type: currentMarker.type,
      colorIndex: marker.getColorByIndex(),
    };
    listMarkers.push(firstMarker);
    for (var m = 1; m < count; m++) {
      currentMarker = markers.getNextMarker(currentMarker);
      var newMarker = {
        name: currentMarker.name,
        start: currentMarker.start.seconds,
        end: currentMarker.end.seconds,
        comments: currentMarker.comments,
        type: currentMarker.type,
        colorIndex: currentMarker.getColorByIndex(),
      };
      listMarkers.push(newMarker);
    }

    return listMarkers;
  } catch (e) {
    return '';
  }
};

export const getClipMarkers = (clip: ProjectItem) => {
  return GetClipMarkers(clip.nodeId);
};

function getBasicMotionProperties(clip: any) {
  var components = clip.clip.components;
  const motionProps: any = {};

  for (var i = 0; i < components.numItems; i++) {
    var comp = components[i];
    if (comp.matchName === 'ADBE Motion') {
      // This is the Basic Motion effect
      for (var p = 0; p < comp.properties.numItems; p++) {
        var prop = comp.properties[p];
        motionProps[prop.displayName] = prop.getValue();
        $.writeln(prop.displayName + ' : ' + prop.getValue());
      }
    }
  }

  return motionProps;
}

export function getAllTracksClipsForNode(sequenceId: string) {
  let sequence;
  if (!sequenceId) {
    sequence = app.project.activeSequence;
  }
  sequence = getSequenceFromNodeId(sequenceId);
  if (!sequence) {
    return null;
  }
  $.writeln('sequence : ' + sequence.projectItem.name);
  const tracksClips = getAllSequenceClips(sequence);
  let timelineClips = [];
  for (var i = 0; i < tracksClips.length; i++) {
    const currentTrackItem = tracksClips[i];
    const currentClip = currentTrackItem.clip;
    const clipMarkers = getClipMarkers(currentClip.projectItem);
    const speed = currentClip.getSpeed();

    let shotName = currentClip.name;
    let match = shotName.match(/_v\d/);
    if (match) {
      shotName = shotName.split(match[0])[0];
    }

    var newClip = {
      track: currentTrackItem.track.replace(' ', ''),
      trackIndex: currentTrackItem.trackIndex,
      sequenceNodeId: currentTrackItem.sequenceNodeId,
      sequenceName: currentTrackItem.sequenceName,
      sequenceStart: currentTrackItem.sequenceStart,
      sequenceFramerate: currentTrackItem.sequenceFramerate,
      clipFramerate: currentTrackItem.sequenceFramerate,
      duration: currentClip.duration.seconds,
      inPoint: currentClip.inPoint.seconds,
      outPoint: currentClip.outPoint.seconds,
      nodeId: currentClip.projectItem.nodeId,
      start: currentClip.start.seconds,
      end: currentClip.end.seconds,
      clipName: currentClip.projectItem.name,
      shotName: shotName,
      filepath: currentClip.projectItem.getMediaPath(),
      markers: clipMarkers,
      speed: speed,
      selected: currentTrackItem.selected,
      motionProps: getBasicMotionProperties(currentTrackItem),
    };
    timelineClips.push(newClip);
  }
  return JSON.stringify({ clips: timelineClips });
}

interface IReplaceMediaOptions {
  nodeId: string;
  oldPath: string;
  newPath: string;
}
export const replaceMedia = function (options: IReplaceMediaOptions) {
  var currentClip = getItemFromNodeId(app.project.rootItem, options.nodeId);
  var pFile = new File(options.oldPath);
  var nFile = new File(options.newPath);

  if (
    currentClip.canChangeMediaPath() &&
    options.nodeId == currentClip.nodeId
  ) {
    currentClip.changeMediaPath(nFile.fsName, false);
    var nameSplit = nFile.absoluteURI.split('/');
    var newBasename = nameSplit[nameSplit.length - 1];
    currentClip.name = newBasename;
    return JSON.stringify({ clipName: newBasename, filepath: nFile.fsName });
  }
};

interface IImportOptions {
  filepath: string;
  isSequence: boolean;
  /** Import into a sub bin of the target bin with this name (created if missing) */
  subBinName?: string;
  /** Target bin, from getImportTargetBinId(). Defaults to the current insertion bin */
  targetBinNodeId?: string;
}

var PROJECT_ITEM_TYPE_BIN = 2;

/** Returns the direct child bin of `parent` named `name`, or null. */
const findChildBin = (parent: ProjectItem, name: string): ProjectItem | null => {
  for (var i = 0; i < parent.children.numItems; i++) {
    var child = parent.children[i];
    if (child.type === PROJECT_ITEM_TYPE_BIN && child.name === name) {
      return child;
    }
  }
  return null;
};

/**
 * nodeId of the bin selected in the Project panel (root if none).
 * Read it once before a batch of imports: importing changes the selection,
 * so the insertion bin would move after the first file.
 */
export const getImportTargetBinId = (): string => {
  var bin = app.project.getInsertionBin() || app.project.rootItem;
  return bin.nodeId;
};

/**
 * Target bin (by nodeId, else the current insertion bin, else root),
 * optionally a sub bin of it named `subBinName`, only created if missing.
 */
const getImportTargetBin = (
  subBinName?: string,
  targetBinNodeId?: string
): ProjectItem => {
  var targetBin: ProjectItem = targetBinNodeId
    ? getItemFromNodeId(app.project.rootItem, targetBinNodeId)
    : app.project.getInsertionBin() || app.project.rootItem;
  if (!subBinName) return targetBin;

  var subBin = findChildBin(targetBin, subBinName);
  if (!subBin) {
    targetBin.createBin(subBinName);
    subBin = findChildBin(targetBin, subBinName);
  }
  return subBin || targetBin;
};

export const importMediaFile = (options: IImportOptions) => {
  const f = new File(options.filepath);
  mediaExists(options.filepath);
  return app.project.importFiles(
    [f.fsName],
    true,
    getImportTargetBin(options.subBinName, options.targetBinNodeId),
    options.isSequence
  );
};

export const importMediaFiles = (filepaths: string[]) => {
  const targetBin = app.project.getInsertionBin();
  app.project.importFiles(filepaths, true, targetBin, false);
};

export const mapSequence = () => {
  const seq = app.project.activeSequence;
  alert(seq.projectItem.nodeId);
  return seq.projectItem.nodeId;
};

export const collectSequenceClips = (
  sequenceId: string,
  sequenceClips: string[]
) => {
  const seq = app.project.activeSequence;

  for (
    let trackIndex = 0;
    trackIndex < seq.videoTracks.numTracks;
    trackIndex++
  ) {
    let track = seq.videoTracks[trackIndex];
    let clips = track.clips;

    for (let clipIndex = 0; clipIndex < clips.numItems; clipIndex++) {
      let clip = clips[clipIndex];

      // Check if the clip is a sequence
      if (clip.projectItem.isSequence()) {
        sequenceClips.push(clip.projectItem.nodeId);
      }
    }
  }

  return JSON.stringify(sequenceClips);
};

export const goToFrame = (frame: number) => {
  var seq = app.project.activeSequence;
  var ticks = (parseInt(seq.timebase) * frame).toString();
  seq.setPlayerPosition(ticks);
};

export const findAndReplace = (options: any) => {
  var selectedClips = [];
  switch (options.scope) {
    case 'project':
      selectedClips = getProjectSelection();
      break;
    case 'timeline':
      selectedClips = getAlltracksSelectedClips();
      break;
    default:
      return;
  }

  for (var c = 0; c < selectedClips.length; c++) {
    const newName = selectedClips[c].name.replace(options.from, options.to);
    selectedClips[c].name = newName;
  }
};

export const addPrefixOrSuffix = (options: any) => {
  var selectedClips = [];
  switch (options.scope) {
    case 'project':
      selectedClips = getProjectSelection();
      break;
    case 'timeline':
      selectedClips = getAlltracksSelectedClips();
      break;
    default:
      return;
  }

  for (var c = 0; c < selectedClips.length; c++) {
    const newName = `${options.prefix ? options.prefix + '_' : ''}${selectedClips[c].name
      }${options.suffix ? '_' + options.suffix : ''}`;
    selectedClips[c].name = newName;
  }
};

export const renameShots = (options: any) => {
  var clips: any[] = [];
  if (options.scope === 'project') {
    clips = getProjectSelection();
    for (var s = 0; s < clips.length; s++) {
      var shotNumber = (options.startValue + s * options.increment).toString();
      var padString = padLeft(shotNumber, options.padding);
      var shotName = options.prefix + padString;
      clips[s].name = shotName;
    }
    return true;
  } else if (options.scope === 'timeline') {
    clips = getAlltracksSelectedClips();
    for (var s = 0; s < clips.length; s++) {
      var shotNumber = (options.startValue + s * options.increment).toString();
      var padString = padLeft(shotNumber, options.padding);
      var shotName = options.prefix + padString;
      clips[s].name = shotName;
    }
    return true;
  }
  return true;
};

const renameClipFromSource = (shot: any) => {
  if (shot.projectItem.canChangeMediaPath()) {
    var shotFile = new File(shot.projectItem.getMediaPath());
    var sourceName = shotFile.displayName;
    shot.projectItem.name = sourceName;
    shot.name = sourceName;
  }
};

// export const renameToFile = () => {
//   var clips = getAlltracksSelectedClips();
//   for (var c = 0; c < clips.length; c++) {
//     renameClipFromSource(clips[c]);
//   }
//   return true;
// };

export const revertToFilename = (scope: 'project' | 'timeline') => {
  // Script to revert selected footage clip names to original file names
  // For Adobe Premiere Pro
  let selectedItems: any[] = [];

  if (scope === 'project') {
    selectedItems = getProjectSelection();
    try {
      // Counter to track how many items were renamed
      let renamedCount = 0;

      // Process each selected item
      for (let i = 0; i < selectedItems.length; i++) {
        let item = selectedItems[i];

        // Check if the item is footage (not a sequence, bin, or other project item)
        if (item.getMediaPath()) {
          // Get the file path
          var filePath = item.getMediaPath();
          var file = new File(filePath);
          item.name = file.name;
          // Increment the counter
          renamedCount++;
        }
      }
      return renamedCount;
    } catch (error) {
      return false;
    }
  }

  if (scope === 'timeline') {
    selectedItems = getAlltracksSelectedClips() as TrackItem[];
    try {
      // Counter to track how many items were renamed
      let renamedCount = 0;

      // Process each selected item
      for (let i = 0; i < selectedItems.length; i++) {
        let item = selectedItems[i] as TrackItem;

        // Check if the item is footage (not a sequence, bin, or other project item)
        if (
          item.projectItem.type === ProjectItemType.CLIP &&
          item.projectItem.isSequence() === false
        ) {
          // Get the file path
          var filePath = item.projectItem.getMediaPath() as any;
          var file = new File(filePath);
          // Extract just the filename from the path
          var fileName = file.name;

          // Remove the file extension if desired (comment out these lines to keep extension)
          // var fileNameWithoutExt = fileName.substring(0, fileName.lastIndexOf('.'));
          // fileName = fileNameWithoutExt;

          // Set the clip name to the file name
          item.name = fileName;
          // Increment the counter
          renamedCount++;
        }
      }
      // Show result in alert
      return (
        'Renamed ' +
        renamedCount +
        ' footage items to their original file names.'
      );
    } catch (error: any) {
      return 'Error renaming files';
    }
  }
};

const getSequenceMedias = (seq: Sequence, medias: Array<any>) => {
  // var medias = [];
  var vTtracks = seq.videoTracks;
  var aTracks = seq.audioTracks;

  function findObjectByKey(array: any[], key: string, value: any) {
    for (var i = 0; i < array.length; i++) {
      if (array[i][key] === value) {
        return array[i];
      }
    }
    return null;
  }

  function normalizeTreePath(t: string) {
    const pName = app.project.name;
    t = t.replace(pName, '');
    t = t.replace(/\\\\/g, '');
    t = t.replace(/\\/g, '/');
    return t;
  }

  function sequenceById(id: string) {
    var sequences = app.project.sequences;
    var len = sequences.numSequences;
    for (var i = 0; i < len; i++) {
      var sequence = sequences[i];
      if (sequence.projectItem.nodeId === id) return sequence;
    }
  }

  function getMediaClips(tracks: any, mediasArray: any[]) {
    for (var t = 0; t < tracks.numTracks; t++) {
      var clips = tracks[t].clips;

      for (var c = 0; c < clips.numItems; c++) {
        var clip = clips[c];

        if (clip.projectItem.isSequence()) {
          const seqId = clip.projectItem.nodeId;
          const nestedSequence = sequenceById(seqId);

          if (!nestedSequence) continue;
          getSequenceMedias(nestedSequence, medias);
        }

        if (clip.projectItem.canChangeMediaPath()) {
          var newClip = {
            name: clip.projectItem.name,
            nodeId: clip.projectItem.nodeId,
            mediaPath: clip.projectItem.getMediaPath(),
            treePath: normalizeTreePath(clip.projectItem.treePath),
          };
          var exists = findObjectByKey(mediasArray, 'nodeId', newClip.nodeId);
          if (!exists) {
            mediasArray.push(newClip);
          }
        }
      }
    }
    return mediasArray;
  }

  medias = getMediaClips(vTtracks, medias);
  var allMedias = getMediaClips(aTracks, medias);

  return allMedias;
};

const getSelectedSequences = (): Array<Sequence> => {
  function isSequenceSelected(node: any, seqArray: any) {
    for (var i = 0; i < seqArray.numSequences; i++) {
      if (seqArray[i].projectItem.nodeId === node) {
        return seqArray[i];
      }
    }
    return null;
  }
  var sequences = [];
  var selection = getProjectSelection();
  if (!selection) {
    return [app.project.activeSequence];
  }
  var projectSequences = app.project.sequences;
  for (var c = 0; c < selection.length; c++) {
    var projSeq = isSequenceSelected(selection[c].nodeId, projectSequences);
    if (projSeq) {
      sequences.push(projSeq);
    }
  }
  if (sequences.length < 1) {
    sequences = [app.project.activeSequence];
  }
  return sequences;
};

export const getSequencesMedias = (
  scope: 'activeSequence' | 'selectedSequences' | 'project'
) => {
  let medias: any[] = [];
  switch (scope) {
    case 'activeSequence':
      medias = getSequenceMedias(app.project.activeSequence, []);
      break;
    case 'project':
      let seqs = app.project.sequences;
      for (let s = 0; s < seqs.numSequences; s++) {
        medias = medias.concat(getSequenceMedias(seqs[s], []));
      }
      break;
    case 'selectedSequences':
      var selectedSequences = getSelectedSequences();

      if (selectedSequences.length < 1) {
        return JSON.stringify({ medias: [], error: 'No Sequence Selected' });
      }
      selectedSequences =
        selectedSequences.length > 0
          ? selectedSequences
          : [app.project.activeSequence];
      for (var s = 0; s < selectedSequences.length; s++) {
        medias = medias.concat(getSequenceMedias(selectedSequences[s], []));
      }
      break;
    default:
      return JSON.stringify({
        medias: getSequenceMedias(app.project.activeSequence, []),
      });
  }
  //@ts-ignore
  const reducedMedias = removeDuplicates(medias);
  return JSON.stringify({ medias: reducedMedias });
};

declare interface BinInput {
  name: string;
  children: Array<BinInput>;
}
declare interface CreateBinInput {
  bins: Array<BinInput>;
  parent: ProjectItem;
}

// export const createBins = (options: CreateBinInput) => {
//   const bins = options.bins;
//   alert(String(bins.length));
//   let parent = options.parent ?? app.project.rootItem;
//   for (var i = 0; i < bins.length; i++) {
//     createBins({ bins: options.bins[i].children, parent: parent });
//     let newParent = parent.createBin(bins[i].name);
//     parent = newParent;
//   }
// };

export const createBins = (options: CreateBinInput) => {
  const bins = options.bins;
  let parent = options.parent ?? app.project.rootItem;

  for (var i = 0; i < bins.length; i++) {
    // Create the current bin as a child of the parent
    let newParent = parent.createBin(bins[i].name);

    // If the current bin has children, call createBins recursively
    if (bins[i].children) {
      createBins({ bins: bins[i].children, parent: newParent });
    }
  }
};

export const GetSequence = (nodeId: string = '') => {
  let sequence;

  if (nodeId) {
    sequence = getSequenceFromNodeId(nodeId) as Sequence;
  } else {
    sequence = app.project.activeSequence;
  }
  var seqTimeStart = new Time();
  seqTimeStart.ticks = sequence.zeroPoint;
  return JSON.stringify({
    sequence: {
      name: sequence.name,
      nodeId: sequence.projectItem.nodeId,
      framerate: timeDisplayToFrameRate(sequence.videoDisplayFormat),
      startTime: seqTimeStart.seconds,
      timebase: sequence.timebase,
    },
  });
};

export const GetSequences = () => {
  const sequences = getSelectedSequences;
};

export const GetSequenceMarkers = (nodeId: string) => {
  const seq = getSequenceFromNodeId(nodeId);
  try {
    const markers = seq!.markers;
    let listMarkers = [];
    var marker = markers.getFirstMarker();
    var count = markers.numMarkers;
    let currentMarker = markers.getFirstMarker();
    if (!currentMarker) {
      alert('The Sequence has no marker.');
      return false;
    }
    var firstMarker = {
      name: currentMarker.name,
      startTicks: currentMarker.start.ticks,
      endTicks: currentMarker.end.ticks,
      startSeconds: currentMarker.start.seconds,
      endSeconds: currentMarker.end.seconds,
      comments: currentMarker.comments,
      type: currentMarker.type,
      colorIndex: marker.getColorByIndex(),
    };
    listMarkers.push(firstMarker);
    for (var m = 1; m < count; m++) {
      currentMarker = markers.getNextMarker(currentMarker);
      var newMarker = {
        name: currentMarker.name,
        startTicks: currentMarker.start.ticks,
        endTicks: currentMarker.end.ticks,
        startSeconds: currentMarker.start.seconds,
        endSeconds: currentMarker.end.seconds,
        comments: currentMarker.comments,
        type: currentMarker.type,
        colorIndex: currentMarker.getColorByIndex(),
      };
      listMarkers.push(newMarker);
    }

    return JSON.stringify({ markers: listMarkers });
  } catch (e: any) {
    return alert(e);
  }
};

export const getSelectedSequencesForNode = (selectedSequences: boolean) => {
  let sequences = [app.project.activeSequence];
  if (selectedSequences) {
    sequences = getSelectedSequences();
  }
  let resultSequences = [];
  for (var i = 0; i < sequences.length; i++) {
    var seq = sequences[i];
    var seqTimeStart = new Time();
    seqTimeStart.ticks = seq.zeroPoint;
    var seqObject = {
      nodeId: seq.projectItem.nodeId,
      name: seq.name,
      startTime: seqTimeStart.seconds,
      framerate: timeDisplayToFrameRate(seq.videoDisplayFormat),
    };
    resultSequences.push(seqObject);
  }

  return JSON.stringify({ sequences: resultSequences });
};

declare interface copySequenceSettingsProps {
  from: string;
  to: Array<string>;
}
export const copySequenceSettings = (options: copySequenceSettingsProps) => {
  const fromSequence = getSequenceFromNodeId(options.from);
  let toSequences = [];

  if (!fromSequence) {
    return;
  }

  for (var i = 0; i < options.to.length; i++) {
    const toSeq = getSequenceFromNodeId(options.to[i]);
    toSequences.push(toSeq);
  }

  const fromSettings = fromSequence.getSettings();

  for (var j = 0; j < toSequences.length; j++) {
    toSequences[j]!.setSettings(fromSettings);
  }
};
declare interface ThumbnailOptions {
  timeInSeconds: number;
  filepath: string;
}

const markerMatch = (markerColor: any, selectedColors: Array<string>) => {
  var markerColors = [
    'Green',
    'Red',
    'Purple',
    'Orange',
    'Yellow',
    'White',
    'Blue',
    'Cyan',
  ];
  var currentColor = markerColors[markerColor.getColorByIndex()];
  if (findInArray(currentColor, selectedColors)) {
    return true;
  }
  return false;
};

export const exportSequenceThumbnails = (markers: Array<ThumbnailOptions>) => {
  app.enableQE();
  let exportedPaths = [];
  var activeSequence = qe.project.getActiveSequence(); // note:

  for (var m = 0; m < markers.length; m++) {
    var outputFile = new File(markers[m].filepath);
    var tickTime = new Time();
    tickTime.seconds = markers[m].timeInSeconds;
    app.project.activeSequence.setPlayerPosition(tickTime.ticks);
    activeSequence.exportFramePNG(tickTime.ticks, outputFile.fsName);
    exportedPaths.push(outputFile.fsName);
  }
  return JSON.stringify({ paths: exportedPaths });
};

declare interface exportFramesForMarkersOptions {
  colors: Array<string>;
}

export const exportFramesForMarkers = (
  options: exportFramesForMarkersOptions
) => {
  var activeSequence = app.project.activeSequence;
  if (activeSequence) {
    var markers = activeSequence.markers;
    var markerCount = markers.numMarkers;
    if (markerCount) {
      var previousMarker;
      var currentMarker;

      for (var i = 0; i < markerCount; i++) {
        if (i === 0) {
          currentMarker = markers.getFirstMarker();
        } else {
          currentMarker = markers.getNextMarker(currentMarker!);
        }
        if (currentMarker && markerMatch(currentMarker, options.colors)) {
          activeSequence.setPlayerPosition(currentMarker.start.ticks);
          previousMarker = currentMarker;
          exportCurrentFrameAsPNG('toto');
        }
      }
      return true;
    } else {
      updateEventPanel('No markers applied to ' + activeSequence.name + '.');
      return false;
    }
  } else {
    updateEventPanel('No active sequence.');
    return false;
  }
};

const exportCurrentFrameAsPNG = (outputFileName: string) => {
  app.enableQE();
  var activeSequence = qe.project.GetActiveSequence() as Sequence;
  // note: make sure a sequence is active in PPro UI
  if (activeSequence) {
    var time = activeSequence.CTI.timecode; // CTI = Current Time Indicator.
    activeSequence.exportFramePNG(time, outputFileName);
  } else {
    updateEventPanel('No active sequence.');
  }
};

export const exportShotToPNG = (shot: any) => {
  var seq = app.project.activeSequence;
  seq.setPlayerPosition(shot.start.ticks);
  exportCurrentFrameAsPNG(shot.name);
};

export const exportClipThumbnail = (ticks: string, outputPath: string) => {
  app.enableQE();
  var outputFile = new File(outputPath);

  var qeSeq = qe.project.getActiveSequence() as Sequence;
  var seq = app.project.activeSequence;
  seq.setPlayerPosition(ticks);

  if (seq) {
    ensureDir(outputFile.absoluteURI);
    var time = qeSeq.CTI.timecode;
    qeSeq.exportFramePNG(time, outputFile.fsName);

    return outputPath;
  } else {
    updateEventPanel('No active sequence.');
  }
};

export const exportStills = (destination: string) => {
  var clips = getAlltracksSelectedClips();
  for (var c = 0; c < clips.length; c++) {
    exportShotToPNG(clips[c]);
  }
  return true;
};

declare interface NewSequenceOptions {
  sequenceName: string;
  templatePath: string;
  presetPath: string;
  uuid?: string;
  projectFile: string;
}

const getSequenceFromName = (id: string): Sequence => {
  const sequences = app.project.sequences;
  for (var s = 0; s < sequences.numSequences; s++) {
    if (sequences[s].name === id) {
      return sequences[s];
    }
  }
  return null;
};

export const newSequenceFromPreset = ({
  sequenceName,
  templatePath,
  presetPath,
  uuid,
  projectFile,
}: NewSequenceOptions) => {
  app.enableQE();
  app.openDocument(templatePath);
  var presetFile = new File(presetPath);
  qe.project.newSequence(uuid, presetFile.fsName);
  const newSeq = getSequenceFromName(uuid!);
  newSeq.projectItem.name = sequenceName;
  app.project.saveAs(projectFile);

  return newSeq.projectItem.nodeId;
};

export const createNewSequenceFromSQP = ({
  sequenceName,
  presetPath,
  uuid,
}: NewSequenceOptions) => {
  app.enableQE();
  var presetFile = new File(presetPath);
  qe.project.newSequence(uuid, presetFile.fsName);
  const newSeq = getSequenceFromName(uuid!);
  newSeq.projectItem.name = sequenceName;
  return newSeq.projectItem.nodeId;
};

declare interface InsertSequenceOptions {
  toInsert: string;
  inSequence: string;
}

export const InsertSequence = ({
  toInsert,
  inSequence,
}: InsertSequenceOptions) => {
  try {
    const sequenceItemToInsert = getSequenceFromNodeId(toInsert);

    const destSequence = getSequenceFromNodeId(inSequence);
    if (sequenceItemToInsert && destSequence) {
      var targetVTrack = destSequence.videoTracks[0];
      if (targetVTrack) {
        // If there are already clips in this track, append this one to the end. Otherwise, insert at start time.
        if (targetVTrack.clips.numItems > 0) {
          var lastClip = targetVTrack.clips[targetVTrack.clips.numItems - 1];
          if (lastClip) {
            targetVTrack.insertClip(
              sequenceItemToInsert.projectItem,
              lastClip.end.seconds
            );
          }
        } else {
          var timeAtZero = new Time();
          timeAtZero.seconds = 0;
          targetVTrack.insertClip(
            sequenceItemToInsert.projectItem,
            timeAtZero.ticks
          );
        }
      }
    }
  } catch (e) {
    alert('error building sequences');
  }
};

export const exportSequenceXml = (filepath: string, sequenceId: string) => {
  const seq = getSequenceFromNodeId(sequenceId);
  if (!seq) {
    alert('Could not find sequence with ID: ' + sequenceId);
    return null;
  }
  seq.exportAsFinalCutProXML(filepath);
  return filepath;
};

export const exportActiveSequenceToAME = (
  outputPath: string,
  presetPath: string,
  region: number,
  startEncoding: boolean,
) => {
  var seq = app.project.activeSequence;
  if (!seq) {
    return JSON.stringify({ success: false, error: 'No active sequence' });
  }

  var outputFile = outputPath + '/' + seq.name;
  app.encoder.launchEncoder();
  var result = app.encoder.encodeSequence(
    seq,
    outputFile,
    presetPath,
    region,
    1,
  );

  if (startEncoding) {
    app.encoder.startBatch();
  }

  return JSON.stringify({ success: true, sequenceName: seq.name });
};

export const versionUpNames = (scope: string) => {
  var clips: any[] = [];
  if (scope === 'project') {
    clips = getProjectSelection();
    for (var s = 0; s < clips.length; s++) {
      const currentVersion = clips[s].name.match(/_v(\d+)$/);
      if (!currentVersion) {
        // selection[c].name = selection[c].name + '_v001';
        alert(`No version token found in ${clips[s].name}`);
        return false;
      }
      const version = parseInt(currentVersion[1]) + 1;
      const versionString = padStart(version.toString(), 3, '0');
      const newName = clips[s].name.replace(/_v(\d+)$/, `_v${versionString}`);
      clips[s].name = newName;
    }
    return true;
  } else if (scope === 'timeline') {
    clips = getAlltracksSelectedClips();
    for (var s = 0; s < clips.length; s++) {
      const currentVersion = clips[s].name.match(/_v(\d+)$/);
      if (!currentVersion) {
        alert(`No version token found in ${clips[s].name}`);
        return false;
      }
      const version = parseInt(currentVersion[1]) + 1;
      const versionString = padStart(version.toString(), 3, '0');
      const newName = clips[s].name.replace(/_v(\d+)$/, `_v${versionString}`);
      clips[s].name = newName;
    }
    return true;
  }
  return true;
};

// Metadata Helpers

export const getPrMetadata = (nodeId: string) => {
  const projectItem = getItemFromNodeId(app.project.rootItem, nodeId);
  // alert(projectItem.nodeId);
  //   let PProMetaURI = 'http://ns.adobe.com/premierePrivateProjectMetaData/1.0/';
  //   if (ExternalObject.AdobeXMPScript === undefined) {
  //     ExternalObject.AdobeXMPScript = new ExternalObject('lib:AdobeXMPScript');
  //   }
  //   if (!app.isDocumentOpen() || !ExternalObject.AdobeXMPScript || !XMPMeta) {
  //     return {};
  //   }

  //   let xmp = new XMPMeta(projectItem.getProjectMetadata());
  //   let result: {
  //     [key: string]: string;
  //   } = {};
  //   for (let i = 0; i < fields.length; i++) {
  //     if (xmp.doesPropertyExist(PProMetaURI, fields[i])) {
  //       result[fields[i]] = xmp.getProperty(PProMetaURI, fields[i]).value;
  //     }
  //   }
  //   return result;
  return projectItem.getProjectMetadata();
};

declare interface GapOptions {
  gap: number;
  trackName: string;
}
export const addGap = ({ gap, trackName }: GapOptions) => {
  app.enableQE();
  const newSeq = app.project.activeSequence;
  if (!trackName) {
    for (var t = 0; newSeq.videoTracks.numTracks; t++) {
      var currentTrack = newSeq.videoTracks[t];
      var numberOfClips = currentTrack.clips.numItems;
      var clips = currentTrack.clips;

      for (var c = numberOfClips - 1; c > 0; c--) {
        var newInTime = new Time();
        newInTime.seconds = gap * c;

        clips[c].move(newInTime);
      }
    }
    return;
  } else {
    for (var t = 0; newSeq.videoTracks.numTracks; t++) {
      var currentTrack = newSeq.videoTracks[t];
      if (currentTrack.name === trackName) {
        var numberOfClips = currentTrack.clips.numItems;
        var clips = currentTrack.clips;

        for (var c = numberOfClips - 1; c > 0; c--) {
          var newInTime = new Time();
          newInTime.seconds = gap * c;

          clips[c].move(newInTime);
        }
        return;
      }
    }
  }
};





// export const getProjectDir = () => {
//   try {
//     if (app.project.path !== null) {
//       //@ts-ignore
//       // Use fsName to get the native file system path
//       const file = new File(app.project.path);
//       return file.parent.fsName;
//     }
//     return '';
//   } catch (e) {
//     return '';
//   }
// };
//// EXPORT PATH BUILDER

/**
 * Selected video clips of the active sequence, shaped like the After Effects
 * comp render data so the Export Path Builder can resolve the same tokens.
 * `silent` skips the alerts (used for the path preview).
 */
export const getSelectedShotsForRender = (silent?: boolean) => {
  var seq = app.project.activeSequence;
  if (!seq) {
    if (!silent) alert('Open a sequence and select the clips to export');
    return JSON.stringify({ shots: [] });
  }

  var projectFileName = app.project.name || '';
  var projectName = projectFileName.replace(/\.prproj$/i, '');
  var projectVersionMatch = projectFileName.match(/_v(\d+)/);
  var projectVersion = projectVersionMatch ? projectVersionMatch[1] : '0';

  // Clip nodeId -> name of the video track it sits on ({track} token)
  var trackNames: { [nodeId: string]: string } = {};
  for (var t = 0; t < seq.videoTracks.numTracks; t++) {
    var track = seq.videoTracks[t];
    for (var c = 0; c < track.clips.numItems; c++) {
      trackNames[track.clips[c].nodeId] = String(track.name || 'V' + (t + 1));
    }
  }

  var selection = seq.getSelection();
  var shots = [];
  for (var i = 0; i < selection.length; i++) {
    var trackItem = selection[i];
    if (trackItem.mediaType !== 'Video') continue;

    // "SH010_comp_v003.mov" -> "SH010_comp"
    var shotName = trackItem.name.replace(/\.[a-z0-9]{2,4}$/i, '');
    var versionMatch = shotName.match(/_v\d/);
    if (versionMatch) {
      shotName = shotName.split(versionMatch[0])[0];
    }

    // Source media info, used for handles
    var sourceItem = trackItem.projectItem;
    var sourceFrameDuration = 0;
    try {
      var fps = sourceItem.getFootageInterpretation().frameRate;
      if (fps > 0) sourceFrameDuration = 1 / fps;
    } catch (e) {}
    if (!sourceFrameDuration) {
      sourceFrameDuration = seq.getSettings().videoFrameRate.seconds;
    }

    shots.push({
      compName: shotName,
      clipName: trackItem.name,
      sourceNodeId: sourceItem ? sourceItem.nodeId : '',
      sourceInSeconds: trackItem.inPoint.seconds,
      sourceOutSeconds: trackItem.outPoint.seconds,
      sourceFrameDuration: sourceFrameDuration,
      nodeId: trackItem.nodeId,
      sequenceName: seq.name,
      trackName: trackNames[trackItem.nodeId] || '',
      sequenceNodeId: seq.projectItem.nodeId,
      startSeconds: trackItem.start.seconds,
      endSeconds: trackItem.end.seconds,
      projectName: projectName,
      projectVersion: projectVersion,
    });
  }

  if (shots.length === 0 && !silent) {
    alert('Select the clips to export in the timeline');
  }
  return JSON.stringify({ shots: shots });
};

interface IShotEncodeJob {
  startSeconds: number;
  endSeconds: number;
  outputPath: string;
  presetPath: string;
  /** Set when exporting with handles: encode the source media instead */
  source?: { projectItemNodeId: string; inSeconds: number; outSeconds: number };
}

var MEDIA_TYPE_ALL = 4;

/**
 * Queues the source media of a clip between inSeconds and outSeconds.
 * The project item's own in/out points are used for the range, then restored.
 */
const encodeSourceRange = (job: IShotEncodeJob): boolean => {
  var source = job.source!;
  var projectItem = getItemFromNodeId(app.project.rootItem, source.projectItemNodeId);
  if (!projectItem) return false;

  var originalIn = projectItem.getInPoint().seconds;
  var originalOut = projectItem.getOutPoint().seconds;
  try {
    projectItem.setInPoint(source.inSeconds, MEDIA_TYPE_ALL);
    projectItem.setOutPoint(source.outSeconds, MEDIA_TYPE_ALL);
    var jobId = app.encoder.encodeProjectItem(
      projectItem,
      job.outputPath,
      job.presetPath,
      1, // ENCODE_IN_TO_OUT
      0,
    );
    return !!jobId;
  } finally {
    projectItem.setInPoint(originalIn, MEDIA_TYPE_ALL);
    projectItem.setOutPoint(originalOut, MEDIA_TYPE_ALL);
  }
};

/**
 * Queues one Media Encoder job per shot/preset. Each shot is encoded as an
 * in-to-out range of its sequence: the sequence in/out points are moved to the
 * clip boundaries before queueing, then restored.
 */
export const encodeShotsWithAME = (options: {
  sequenceNodeId: string;
  jobs: IShotEncodeJob[];
  startBatch: boolean;
}) => {
  var seq = app.project.activeSequence;
  if (!seq || seq.projectItem.nodeId !== options.sequenceNodeId) {
    seq = getSequenceFromNodeId(options.sequenceNodeId) as Sequence;
  }
  if (!seq) {
    return JSON.stringify({ queued: 0, failed: options.jobs.length, error: 'Sequence not found' });
  }

  // getInPoint()/getOutPoint() return timecode strings, use the Time versions
  var originalIn = seq.getInPointAsTime().seconds;
  var originalOut = seq.getOutPointAsTime().seconds;
  var ENCODE_IN_TO_OUT = 1;
  var queued = 0;
  var failed = 0;

  app.encoder.launchEncoder();
  for (var i = 0; i < options.jobs.length; i++) {
    var job = options.jobs[i];
    try {
      ensureDir(job.outputPath);
      if (job.source) {
        if (encodeSourceRange(job)) queued++;
        else failed++;
        continue;
      }
      seq.setInPoint(job.startSeconds);
      seq.setOutPoint(job.endSeconds);
      var jobId = app.encoder.encodeSequence(
        seq,
        job.outputPath,
        job.presetPath,
        ENCODE_IN_TO_OUT,
        0,
      );
      if (jobId) queued++;
      else failed++;
    } catch (e) {
      failed++;
    }
  }

  // Put the sequence back the way it was
  seq.setInPoint(originalIn);
  seq.setOutPoint(originalOut);

  if (options.startBatch && queued > 0) {
    app.encoder.startBatch();
  }
  return JSON.stringify({ queued: queued, failed: failed });
};
